// Build tooling only: never import this module from src/ or a server handler.
import { mkdir, readFile, writeFile, stat, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { existingImage, imagePath, originalImageUrl } from './anime-image-utils.mjs';

const BASE = 'https://animexapi.lovable.app';
const root = resolve(import.meta.dirname, '..');
const manifestPath = resolve(root, 'src/assets/anime-images.json');
const publicDir = resolve(root, 'public');

async function json(url, options = {}) {
  // The catalog can take tens of seconds to answer; a slow list must not leave its covers remote.
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`Image catalog request failed (${response.status})`);
      const body = await response.json();
      if (body.success === false) throw new Error('Image catalog returned an error');
      return body.data ?? body;
    } catch (error) { last = error; }
  }
  throw last;
}

export async function syncAnimeImages(env = process.env) {
  let previous = { byId: {}, byUrl: {} };
  try { previous = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { /* First deployment. */ }
  const manifest = structuredClone(previous);
  const items = new Map();
  const put = (item) => {
    const id = item.anilistId ?? item.id;
    if (!id) return;
    const old = items.get(String(id)) ?? {};
    items.set(String(id), { ...old, ...item });
  };
  let failures = 0;
  const missing = [];
  await Promise.all([
    ...['trending', 'popular', 'top-rated'].map(async (list) => {
      try { const page = await json(`${BASE}/api/list/${list}?p=1`); (page.media ?? []).forEach(put); }
      catch { failures++; console.warn(`No se pudo actualizar la lista ${list}; se conservan las imágenes anteriores.`); }
    }),
    (async () => {
      try { (await json(`${BASE}/api/list/latest-episodes`)).forEach(put); }
      catch { failures++; console.warn('No se pudo actualizar la lista de últimos episodios; se conservan las imágenes anteriores.'); }
    })(),
    (async () => {
      try { for (const day of await json(`${BASE}/api/schedule`)) (day.items ?? []).forEach(put); }
      catch { failures++; console.warn('No se pudo actualizar el horario; se conservan las imágenes anteriores.'); }
    })(),
    (async () => {
      const url = env.VITE_SUPABASE_URL ?? env.SUPABASE_URL;
      const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key) { console.warn('Catálogo registrado sin configuración; solo se actualizan las listas públicas.'); return; }
      for (let offset = 0; ; offset += 500) {
        const rows = await json(`${url}/rest/v1/contents?select=id,title,cover_url,hd_cover_url&order=id&limit=500&offset=${offset}`, { headers: { apikey: key } });
        rows.forEach((row) => put({ id: row.id, title: row.title, cover: row.hd_cover_url || row.cover_url, originalCover: row.cover_url, alternateCover: row.hd_cover_url }));
        if (rows.length < 500) break;
      }
    })(),
  ]);

  // AniList supplies the real wide banner, never an invented or stretched poster.
  const ids = [...items.values()].map((item) => item.anilistId).filter(Number.isInteger);
  for (let offset = 0; offset < ids.length; offset += 50) {
    try {
      const data = await json('https://graphql.anilist.co', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id bannerImage coverImage{extraLarge} genres description(asHtml:false) averageScore seasonYear}}}', variables: { ids: ids.slice(offset, offset + 50) } }),
      });
      for (const media of data.Page?.media ?? []) {
        const item = items.get(String(media.id));
        if (item) Object.assign(item, { banner: media.bannerImage, hdCover: media.coverImage?.extraLarge, genres: media.genres, synopsis: media.description?.replace(/<[^>]*>/g, '').trim(), score: media.averageScore, year: media.seasonYear });
      }
    } catch { failures++; console.warn('AniList no respondió; se conservan las imágenes disponibles.'); }
  }

  let downloaded = 0, skipped = 0;
  const tasks = [...items.entries()];
  let next = 0;
  async function worker() {
    for (;;) {
      const pair = tasks[next++];
      if (!pair) return;
      const [id, item] = pair;
      const entry = { ...(manifest.byId[id] ?? {}), title: item.title || item.animeTitle };
      for (const field of ['genres', 'synopsis', 'score', 'year']) if (item[field] != null) entry[field] = item[field];
      for (const role of ['cover', 'banner']) {
        const candidates = role === 'cover' ? [item.hdCover, item.cover, item.alternateCover, item.originalCover] : [item.banner];
        const source = candidates.find(Boolean);
        if (!source) continue;
        const local = imagePath(id, role, source);
        const file = resolve(publicDir, local.slice(1));
        if (await existingImage(file, stat)) skipped++;
        else {
          try {
            const response = await fetch(originalImageUrl(source), { signal: AbortSignal.timeout(30000) });
            if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('Unavailable image');
            const raw = Buffer.from(await response.arrayBuffer());
            if (raw.length > 15_000_000) throw new Error('Oversized image');
            const output = await sharp(raw).rotate().resize({ width: role === 'banner' ? 1920 : 1200, withoutEnlargement: true }).webp({ quality: 82, effort: 6 }).toBuffer();
            await mkdir(resolve(file, '..'), { recursive: true });
            await writeFile(`${file}.tmp`, output);
            await rename(`${file}.tmp`, file);
            downloaded++;
          } catch { failures++; missing.push({ id, role, title: entry.title }); console.warn(`Imagen no disponible para ${id} (${role}); se conserva la anterior.`); continue; }
        }
        entry[role] = local;
        for (const candidate of candidates.filter(Boolean)) {
          manifest.byUrl[candidate] = local;
          manifest.byUrl[originalImageUrl(candidate)] = local;
        }
      }
      if (entry.cover || entry.banner) manifest.byId[id] = entry;
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  if (!Object.keys(manifest.byId).length) throw new Error('No se pudieron guardar portadas físicas.');
  await mkdir(resolve(manifestPath, '..'), { recursive: true });
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Portadas físicas: ${Object.keys(manifest.byId).length} animes; ${downloaded} archivos nuevos, ${skipped} existentes, ${failures} incidencias.`);
  return { downloaded, skipped, failures, missing };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { loadEnv } = await import('vite');
  await syncAnimeImages({ ...loadEnv('production', root, ''), ...process.env });
}