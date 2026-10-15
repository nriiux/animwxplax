import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Loader2, Search, X } from "@/components/app-icons";
import { ProvidersPanel, useJimovProviders } from "@/components/admin-jimov";
import { apiImportChunk, apiReject, apiRejectedKeys, apiSearch } from "@/lib/animeav.functions";
import { jimovImportChunk, jimovSearch } from "@/lib/jimov.functions";
import { anikotoImport, anikotoSearch } from "@/lib/anikoto.functions";

type SrcId = "animeav" | "tioanime" | "anikoto";
const NAMES: Record<SrcId, string> = { animeav: "AnimeAV", tioanime: "TioAnime", anikoto: "Anikoto" };
const PREFIX: Record<SrcId, string> = { animeav: "", tioanime: "tio-", anikoto: "ak-" };
type Season = { ref: string; title: string; season: number | null; episodes: number; added: boolean };
type Result = { src: SrcId; key: string; title: string; cover: string | null; seasons: Season[]; added: boolean };
type SrcState = { status: "idle" | "loading" | "ok" | "down"; results: Result[]; error?: string | undefined };
const empty: Record<SrcId, SrcState> = { animeav: { status: "idle", results: [] }, tioanime: { status: "idle", results: [] }, anikoto: { status: "idle", results: [] } };

const mergeKey = (t: string) => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[:\-–(].*$/, "")
  .replace(/\b(\d+(st|nd|rd|th)\s+season|season\s*\d+|temporada\s*\d+|part\s*\d+|parte\s*\d+|ii+|iv|\d+)\b/g, "")
  .replace(/[^a-z0-9]+/g, "");
const total = (r: Result) => r.seasons.reduce((n, s) => n + s.episodes, 0);
const rejKey = (r: Result) => (PREFIX[r.src] + r.key).replace(/[^a-z0-9-]+/gi, "-").slice(0, 200);

export function ApiTab({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const searchAv = useServerFn(apiSearch);
  const searchTio = useServerFn(jimovSearch);
  const searchAk = useServerFn(anikotoSearch);
  const rejected = useServerFn(apiRejectedKeys);
  const jm = useJimovProviders(token, onAuthError);
  const tio = jm.providers.find((p) => p.provider_path === "tioanime");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [st, setSt] = useState(empty);
  const [rej, setRej] = useState<Set<string>>(new Set());
  const reqId = useRef(0);

  useEffect(() => { rejected({ data: { token } }).then((k) => setRej(new Set(k))).catch(() => {}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const run = (t: string) => {
    const id = ++reqId.current;
    setTerm(t);
    if (!t) return setSt(empty);
    setSt({ animeav: { status: "loading", results: [] }, tioanime: { status: tio ? "loading" : "down", results: [], error: tio ? undefined : "No configurada" }, anikoto: { status: "loading", results: [] } });
    const set = (src: SrcId, s: SrcState) => id === reqId.current && setSt((p) => ({ ...p, [src]: s }));
    const fail = (src: SrcId) => (e: Error) => { if (/Unauthorized|expired/i.test(e.message)) onAuthError(); set(src, { status: "down", results: [], error: "No responde" }); };

    searchAv({ data: { token, q: t } }).then((r) => set("animeav", r.ok ? { status: "ok", results: r.groups.map((g) => ({
      src: "animeav", key: g.key, title: g.title, cover: g.cover, added: g.seasons.every((s) => s.added),
      seasons: g.seasons.filter((s) => s.verified).map((s) => ({ ref: s.slug, title: s.title, season: /tv/i.test(s.type) ? 0 : null, episodes: s.episodes, added: s.added })),
    })) } : { status: "down", results: [], error: r.error })).catch(fail("animeav"));

    if (tio) searchTio({ data: { token, providerId: tio.id, q: t } }).then((r) => set("tioanime", r.ok ? { status: "ok", results: r.groups.map((g) => ({
      src: "tioanime", key: g.key, title: g.title, cover: g.cover, added: g.seasons.every((s) => s.added),
      seasons: g.seasons.map((s) => ({ ref: s.slug, title: s.name, season: s.season, episodes: s.episodes, added: s.added })),
    })) } : { status: "down", results: [], error: r.error })).catch(fail("tioanime"));

    searchAk({ data: { token, q: t } }).then((r) => set("anikoto", r.ok ? { status: "ok", results: r.groups.map((g) => ({
      src: "anikoto", key: g.key, title: g.title, cover: g.cover, added: g.added,
      seasons: g.seasons.map((s) => ({ ref: String(s.id), title: s.title, season: s.season, episodes: s.episodes, added: g.added })),
    })) } : { status: "down", results: [], error: r.error })).catch(fail("anikoto"));
  };

  useEffect(() => {
    const h = setTimeout(() => run(q.trim()), 500);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tio?.id]);

  const series = useMemo(() => {
    const map = new Map<string, Result[]>();
    for (const s of Object.values(st)) for (const r of s.results) {
      if (rej.has(rejKey(r))) continue;
      const k = mergeKey(r.title) || `${r.src}:${r.key}`;
      const list = map.get(k) ?? [];
      if (!list.some((x) => x.src === r.src)) list.push(r);
      else map.set(`${k}:${r.src}:${r.key}`, [r]);
      map.set(k, list);
    }
    return [...map.entries()]
      .map(([k, list]) => ({ k, list: list.filter(Boolean).sort((a, b) => total(b) - total(a)) }))
      .filter((x) => x.list.length)
      .sort((a, b) => b.list.length - a.list.length || total(b.list[0]!) - total(a.list[0]!));
  }, [st, rej]);

  const anyLoading = Object.values(st).some((s) => s.status === "loading");
  return (
    <section className="settings-section apx">
      <form className="api-search" onSubmit={(e) => { e.preventDefault(); run(q.trim()); }}>
        <Search />
        <input type="search" placeholder="Buscar anime en AnimeAV, TioAnime y Anikoto" value={q} onChange={(e) => setQ(e.target.value)} autoCorrect="off" enterKeyHint="search" />
        {anyLoading && <Loader2 className="animate-spin" />}
      </form>
      {term && (
        <div className="apx-status">
          {(Object.keys(NAMES) as SrcId[]).map((id) => {
            const s = st[id];
            const label = s.status === "loading" ? "Buscando…" : s.status === "down" ? (s.error === "No configurada" ? "No configurada" : "Caída") : s.results.length ? `${s.results.length} resultado(s)` : "Sin resultados";
            return <span key={id} data-state={s.status === "ok" && !s.results.length ? "empty" : s.status} title={s.error}><i />{NAMES[id]} · {label}</span>;
          })}
        </div>
      )}
      {!term && <p className="catalog-note">Escribe el nombre de un anime para comparar las tres fuentes.</p>}
      {term && !anyLoading && !series.length && <p className="catalog-note">Ninguna API encontró «{term}».</p>}
      <div className="apx-list">
        {series.map(({ k, list }) => (
          <SeriesCard key={k} list={list} token={token} tioId={tio?.id} onReject={(r) => setRej((p) => new Set(p).add(rejKey(r)))} />
        ))}
      </div>
      <ProvidersPanel token={token} providers={jm.providers} logs={jm.logs} reload={() => void jm.reload()} />
    </section>
  );
}

function SeriesCard({ list, token, tioId, onReject }: { list: Result[]; token: string; tioId?: string | undefined; onReject: (r: Result) => void }) {
  const head = list.find((r) => r.cover) ?? list[0]!;
  return (
    <article className="apx-card">
      <header>
        {head.cover ? <img src={head.cover} alt="" loading="lazy" /> : <div className="api-ph"><Search /></div>}
        <div>
          <h3>{head.title}</h3>
          <p>{list.length} {list.length === 1 ? "fuente" : "fuentes"} · más completa: {NAMES[list[0]!.src]}</p>
        </div>
      </header>
      {list.map((r, i) => <SourcePanel key={r.src} r={r} open={i === 0} token={token} tioId={tioId} onReject={() => onReject(r)} />)}
    </article>
  );
}

function SourcePanel({ r, open, token, tioId, onReject }: { r: Result; open: boolean; token: string; tioId?: string | undefined; onReject: () => void }) {
  const avChunk = useServerFn(apiImportChunk);
  const tioChunk = useServerFn(jimovImportChunk);
  const akImport = useServerFn(anikotoImport);
  const reject = useServerFn(apiReject);
  const [msg, setMsg] = useState<{ kind: "work" | "ok" | "err"; text: string } | null>(r.added ? { kind: "ok", text: "Ya está en la app" } : null);
  const busy = msg?.kind === "work";
  // Number regular seasons 1..n, then specials after them.
  const numbered = useMemo(() => {
    let n = 0;
    const regs = r.seasons.map((s) => (s.season === null ? null : r.src === "animeav" ? ++n : Math.max(++n, s.season)));
    let extra = Math.max(0, ...regs.map((x) => x ?? 0));
    return r.seasons.map((s, i) => ({ ...s, no: regs[i] ?? ++extra, special: s.season === null }));
  }, [r]);
  const eps = total(r);
  const regular = numbered.filter((s) => !s.special).length;

  const accept = async () => {
    const todo = numbered.filter((s) => s.episodes > 0);
    if (!todo.length) return;
    const failed: number[] = [];
    try {
      for (const s of todo) {
        setMsg({ kind: "work", text: `Temporada ${s.no}…` });
        if (r.src === "anikoto") {
          const x = await akImport({ data: { token, groupKey: r.key, groupTitle: r.title, id: Number(s.ref), season: s.no } });
          failed.push(...x.failed);
        } else {
          let from = 0;
          for (;;) {
            const x = r.src === "animeav"
              ? await avChunk({ data: { token, groupKey: r.key, groupTitle: r.title, slug: s.ref, season: s.no, from } })
              : await tioChunk({ data: { token, providerId: tioId!, slug: s.ref, season: s.no, from } });
            failed.push(...x.failed);
            setMsg({ kind: "work", text: `Temporada ${s.no} · ${x.next}/${x.total}` });
            if (x.done) break;
            from = x.next;
          }
        }
      }
      setMsg({ kind: "ok", text: failed.length ? `Aceptada · ${failed.length} cap. sin video` : "Aceptada · ya aparece en Inicio" });
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message || "Falló, intenta de nuevo" });
    }
  };

  const doReject = async () => {
    setMsg({ kind: "work", text: "Rechazando…" });
    try {
      await reject({ data: { token, groupKey: rejKey(r), title: r.title.slice(0, 300), slugs: r.src === "anikoto" ? [] : r.seasons.map((s) => s.ref).slice(0, 50) } });
      onReject();
    } catch { setMsg({ kind: "err", text: "No se pudo rechazar" }); }
  };

  return (
    <details className="apx-src" open={open} data-src={r.src}>
      <summary>
        <ChevronRight className="apx-chev" />
        <b>{NAMES[r.src]}</b>
        <span>{regular || numbered.length} temp. · {eps} cap.</span>
      </summary>
      <ul>
        {numbered.map((s) => (
          <li key={s.ref}>
            <span>{s.special ? `Especial ${s.no}` : `Temporada ${s.no}`}</span>
            <small>{s.episodes ? `${s.episodes} ${s.episodes === 1 ? "capítulo" : "capítulos"}` : "Sin capítulos"}</small>
          </li>
        ))}
      </ul>
      {msg && <p className={`apx-msg apx-${msg.kind}`}>{msg.kind === "work" && <Loader2 className="animate-spin" />}{msg.text}</p>}
      <div className="apx-actions">
        <button type="button" className="apx-accept" disabled={busy || !eps} onClick={() => void accept()}><Check />{r.added || msg?.kind === "ok" ? "Actualizar" : "Accept"}</button>
        <button type="button" className="apx-reject" disabled={busy} onClick={() => void doReject()}><X />Reject</button>
      </div>
    </details>
  );
}
