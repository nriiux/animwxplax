// Pure helpers for rewriting HLS playlists so every child URI goes through the app's signed proxy.

const ATTR_URI = /URI="([^"]+)"/g;

function resolve(uri: string, base: string) {
  try { return new URL(uri, base).toString(); } catch { return null; }
}

/** Absolute URLs referenced by a playlist (segments, variants, keys, maps, media tracks). */
export function playlistUris(text: string, base: string): string[] {
  const out = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      for (const m of line.matchAll(ATTR_URI)) { const u = resolve(m[1]!, base); if (u) out.add(u); }
      continue;
    }
    const u = resolve(line, base);
    if (u) out.add(u);
  }
  return [...out];
}

/** Replaces every URI in the playlist with its mapped (proxied) value. */
export function rewritePlaylist(text: string, base: string, map: Map<string, string>): string {
  return text.split(/\r?\n/).map((raw) => {
    const line = raw.trim();
    if (!line) return raw;
    if (line.startsWith("#")) {
      return raw.replace(ATTR_URI, (all, uri: string) => {
        const u = resolve(uri, base);
        return u && map.has(u) ? `URI="${map.get(u)}"` : all;
      });
    }
    const u = resolve(line, base);
    return u && map.has(u) ? map.get(u)! : raw;
  }).join("\n");
}

export function isPlaylist(text: string) {
  return text.trimStart().startsWith("#EXTM3U");
}
