import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, House, Monitor, AlertCircle } from "@/components/app-icons";
import { AxError, Skel } from "@/components/animex-ui";
import { animeQuery, AnimexError, embedUrl, pickEmbed, streamQuery, type Embed } from "@/lib/animex";
import { recordProgress } from "@/lib/animex-store";
import { getNativeStream, type NativeSource } from "@/lib/animex.functions";
import { readPrefs, setPref, usePrefs } from "@/lib/prefs";
import { isAvailableServer, rememberedServer } from "@/lib/player-servers";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { type ZenServer, type ZenSource } from "@/components/zen-player";
import { VideoPlayer } from "@/components/video-player";
import { aniflowQuery, animesQuery, latamQuery, nativeQuery, tioQuery } from "@/lib/zen-queries";
import { Download } from "lucide-react";
import { EpisodeDetails } from "@/components/episode-details";
import { SeasonList } from "@/components/season-list";
import { backupsNeeded, chooseSource, TIO_ID, PROVIDER_PRIORITY_GRACE_MS, tierOf, type WTier } from "@/lib/zen-waterfall";

export const Route = createFileRoute("/episodio/$slug/$anilistId/$episode")({
  head: () => ({
    meta: [
      { title: "Reproductor — AniVell" },
      { name: "description", content: "Mira el episodio con subtítulos en español o audio doblado." },
      { property: "og:title", content: "Reproductor — AniVell" },
      { property: "og:description", content: "Mira el episodio con subtítulos en español o audio doblado." },
      { property: "og:type", content: "video.episode" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context, params }) => {
    if (typeof window === "undefined") return;
    void context.queryClient.prefetchQuery(animeQuery(params.slug));
  },
  component: EpisodePage,
});

const NO_SOURCES = "No hay servidores disponibles en español para este episodio en este momento. Vuelve a intentarlo más tarde.";
const LANG_LABEL: Record<string, string> = { sub: "Subtitulado", dub: "Doblado" };

function EpisodePage() {
  const { slug, anilistId: idStr, episode: epStr } = Route.useParams();
  const anilistId = Number(idStr), episode = Number(epStr);
  const router = useRouter();
  const [allEpisodes, setAllEpisodes] = useState(false);
  const prefs = usePrefs();
  const anime = useQuery(animeQuery(slug));
  const stream = useQuery({ ...streamQuery(slug, anilistId, episode), enabled: false });

  const epList = useMemo(() => [...(anime.data?.episodes ?? [])].sort((a, b) => a.number - b.number), [anime.data]);
  const idx = epList.findIndex((e) => e.number === episode);
  const next = idx >= 0 ? epList[idx + 1] : undefined;
  const epInfo = idx >= 0 ? epList[idx] : undefined;

  // Save that this episode was opened (minute is added by the native player).
  useEffect(() => {
    if (!anime.data) return;
    recordProgress({ slug, anilistId, title: anime.data.title, cover: anime.data.cover, episode, position: 0, duration: 0 });
  }, [anime.data, slug, anilistId, episode]);

  const noSources = stream.isError && stream.error instanceof AnimexError && stream.error.status === 404;
  const go = (n: number) => router.navigate({ to: "/episodio/$slug/$anilistId/$episode", params: { slug, anilistId: idStr, episode: String(n) }, replace: true });

  return (
    <div className="ax-player-page">
      <header className="ax-player-top">
        <Link to="/anime/$slug" params={{ slug }} className="ax-back ax-back-inline" aria-label="Volver a la ficha"><ChevronLeft strokeWidth={2.6} /></Link>
        <Link to="/" className="ax-back ax-back-inline" aria-label="Inicio"><House strokeWidth={2.4} /></Link>
      </header>

      <div className="ax-stage">
        {/* Always the app's own player; AnimeX is only a stream source, never an embed. */}
        <ZenHost key={`${anilistId}-${episode}`} slug={slug} anilistId={anilistId} episode={episode} title={anime.data?.title ?? ""} cover={anime.data?.cover ?? ""} nextEp={next?.number} episodes={epList} onEpisode={go} preferred={prefs.server} onNext={next ? () => go(next.number) : undefined} onEnded={() => next && prefs.autoNext && go(next.number)} />
      </div>

      <EpisodeDetails anime={anime.data} episode={episode} info={epInfo} slug={slug} />
      {epList.length > 1 && (
        <section className="ax-section ax-player-eps episode-list">
          {next && <>
            <h2 className="ax-eprow-head">Siguiente episodio</h2>
            <div className="episode-next"><EpRow e={next} art={anime.data?.banner || anime.data?.cover || ""} onPick={go} /><Button variant="ghost" disabled aria-label="Descarga no disponible" title="Este servidor no ofrece descargas"><Download /></Button></div>
          </>}
          <Button variant="ghost" className="episode-all" aria-expanded={allEpisodes} aria-controls="all-episodes" onClick={() => setAllEpisodes(!allEpisodes)}>{allEpisodes ? "Ocultar episodios" : "Todos Los Episodios"}</Button>
          {allEpisodes && <div id="all-episodes" className="ax-eprows">
            {epList.map((e) => <EpRow key={e.number} e={e} art={anime.data?.banner || anime.data?.cover || ""} on={e.number === episode} onPick={go} />)}
          </div>}
        </section>
      )}
      {allEpisodes && <SeasonList slug={slug} />}
    </div>
  );
}

function EpRow({ e, art, on, onPick }: { e: { number: number; title?: string | null; image?: string | null; hasSub?: boolean; hasDub?: boolean }; art: string; on?: boolean; onPick: (n: number) => void }) {
  const img = e.image || art;
  const lang = [e.hasDub && "Dob", (e.hasSub ?? true) && "Sub"].filter(Boolean).join(" | ");
  return (
    <Button variant="ghost" type="button" className="ax-eprow" data-on={on} aria-current={on ? "true" : undefined} onClick={() => onPick(e.number)}>
      <span className="ax-eprow-art">
        {img && <img src={img} alt="" loading="lazy" decoding="async" />}
        <span className="ax-eprow-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
        {on && <span className="ax-eprow-badge">Viendo</span>}
      </span>
      <span className="ax-eprow-text">
        <strong>{e.number}. {e.title || `Episodio ${e.number}`}</strong>
        <small>{lang}</small>
      </span>
    </Button>
  );
}

function Unavailable() {
  return (
    <div className="ax-stage-msg ax-unavailable">
      <AlertCircle aria-hidden="true" />
      <strong>Sin servidores en español</strong>
      <p>{NO_SOURCES}</p>
    </div>
  );
}

function ServerChips({ items, current, onPick }: { items: { id: string; label: string }[]; current: string; onPick: (id: string) => void }) {
  return (
    <div className="ax-servers" role="radiogroup" aria-label="Servidor">
      {items.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={s.id === current} data-on={s.id === current} onClick={() => onPick(s.id)}>
          <Monitor aria-hidden="true" />{s.label}
        </button>
      ))}
    </div>
  );
}

function EmbedPlayer({ embeds, loadingServers, primaryMissing, slug, anilistId, episode, preferred }: { embeds: Embed[] | undefined; loadingServers: boolean; primaryMissing: boolean; slug: string; anilistId: number; episode: number; title: string; titlePending: boolean; preferred: string }) {
  const [choice, setChoice] = useState<{ provider: string; lang: string } | null>(null);
  useEffect(() => {
    const saved = readPrefs().webServer;
    if (saved && isAvailableServer(saved)) {
      const [provider, lang] = saved.split(":");
      if (provider && lang) setChoice({ provider, lang });
    }
  }, []);
  const list = (embeds ?? []).filter((e) => isAvailableServer(e.providerId));
  const langs = [...new Set(list.map((e) => e.language))];
  const selected = list.find((e) => e.providerId === choice?.provider && e.language === choice.lang);
  const apiDefault = selected ?? list.find((e) => e.default) ?? list[0];
  const lang = apiDefault?.language ?? choice?.lang ?? "sub";
  const provider = apiDefault?.providerId ?? choice?.provider ?? "";
  const pool = list.filter((e) => e.language === lang);
  const src = choice && (loadingServers || selected) ? embedUrl(slug, anilistId, episode, choice.provider, choice.lang) : embedUrl(slug, anilistId, episode);
  const pick = (provider: string, lang: string) => { setChoice({ provider, lang }); setPref("webServer", `${provider}:${lang}`); };
  return <>
    <div className="ax-frame">{primaryMissing ? <Unavailable /> : <iframe src={src} title="Reproductor" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="no-referrer" />}</div>
    <div className="ax-controls">
      {!loadingServers && langs.length > 1 && <div className="ax-seg ax-seg-sm">{langs.map((l) => <Button variant="ghost" key={l} data-on={l === lang} onClick={() => pick(pickEmbed(list, preferred, l)?.providerId ?? provider, l)}>{LANG_LABEL[l] ?? l}</Button>)}</div>}
      {loadingServers ? <Skel className="ax-skel-line" /> : <ServerChips items={pool.map((e) => ({ id: e.providerId, label: e.name.toUpperCase() }))} current={provider} onPick={(id) => pick(id, lang)} />}
    </div>
  </>;
}

function NativePlayer({ slug, anilistId, episode, title, cover, preferred, onEnded }: { slug: string; anilistId: number; episode: number; title: string; cover: string; preferred: string; onEnded: () => void }) {
  const fetchNative = useServerFn(getNativeStream);
  const q = useQuery({ queryKey: ["animex", "native", slug, anilistId, episode], queryFn: () => fetchNative({ data: { slug, anilistId, episode } }), staleTime: 4 * 60_000, retry: 1 });
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => { setPick(rememberedServer(readPrefs().serverPick, readPrefs().lastServer)); }, []);
  if (q.isPending) return <Skel className="ax-skel-video" />;
  if (q.isError) return <div className="ax-stage-msg"><AxError error={q.error} onRetry={() => q.refetch()} /></div>;
  if (!q.data.ok) return q.data.reason === "no-sources" ? <Unavailable /> : <div className="ax-stage-msg"><AxError error={new Error(q.data.message)} onRetry={() => q.refetch()} /></div>;
  const sources = q.data.sources.filter((s) => isAvailableServer(s.provider));
  const id = (s: NativeSource) => `${s.provider}:${s.language}`;
  const cur = sources.find((s) => id(s) === pick) ?? sources.find((s) => s.provider.toLowerCase() === preferred) ?? sources[0];
  if (!cur) return <Unavailable />;
  return (
    <>
      <NativeVideo key={id(cur)} source={cur} poster={cover} onProgress={(t, d) => title && recordProgress({ slug, anilistId, title, cover, episode, position: t, duration: d })} onEnded={onEnded} />
      <div className="ax-controls">
        <ServerChips items={sources.map((s) => ({ id: id(s), label: `${s.provider.toUpperCase()} · ${s.language === "dub" ? "DUB" : "SUB"}` }))} current={id(cur)} onPick={(id) => { setPick(id); setPref("serverPick", id); setPref("lastServer", id); }} />
      </div>
    </>
  );
}

function NativeVideo({ source, poster, onProgress, onEnded }: { source: NativeSource; poster: string; onProgress: (t: number, d: number) => void; onEnded: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let destroy = () => {};
    let alive = true;
    if (source.type === "mp4" || el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = source.src;
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (!alive) return;
        if (!Hls.isSupported()) { setFailed(true); return; }
        const h = new Hls({ manifestLoadingMaxRetry: 3, fragLoadingMaxRetry: 5 });
        h.on(Hls.Events.ERROR, (_e: unknown, d: { fatal?: boolean }) => { if (d.fatal) setFailed(true); });
        h.loadSource(source.src);
        h.attachMedia(el);
        destroy = () => h.destroy();
      });
    }
    return () => { alive = false; destroy(); el.removeAttribute("src"); el.load(); };
  }, [source.src, source.type]);
  if (failed) return <div className="ax-stage-msg"><AxError error={new Error("Este servidor no respondió. Prueba otro servidor o el reproductor Web.")} /></div>;
  return (
    <div className="ax-frame">
      <video
        ref={ref}
        controls
        playsInline
        autoPlay
        crossOrigin="anonymous"
        onError={() => setFailed(true)}
        onEnded={onEnded}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (Math.abs(el.currentTime - last.current) < 10) return;
          last.current = el.currentTime;
          onProgress(el.currentTime, el.duration || 0);
        }}
      >
        {source.subtitles.map((s, i) => <track key={s.src} kind="subtitles" label={s.label} srcLang="es" src={s.src} default={i === 0} />)}
      </video>
    </div>
  );
}

const TIO = TIO_ID;

type Tier = WTier<ZenSource>;

// AnimeAV1 order: Henaojara (MP4Upload), TioAnime (YourUpload), Henaojara (Uqload), then the rest.
const AV1_ORDER = [/mp4upload/i, /yourupload/i, /uqload/i];
function sortAnimes<T extends { label: string; lang: string }>(list: T[]): T[] {
  const rank = (s: T) => { const i = AV1_ORDER.findIndex((r) => r.test(s.label)); return (s.lang === "sub" ? 0 : 10) + (i < 0 ? 5 : i); };
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/**
 * Direct player host: AnimeX first, then AniFlow, AnimeAV1 and TioAnime (YourUpload MP4),
 * then LatamAnime. A server that lacks the episode or fails
 * mid-playback is skipped automatically, resuming at the same second.
 */
function ZenHost({ slug, anilistId, episode, title, cover, nextEp, episodes, onEpisode, preferred, onEnded, onNext }: { slug: string; anilistId: number; episode: number; title: string; cover: string; nextEp: number | undefined; episodes: { number: number; title?: string | null }[]; onEpisode: (episode: number) => void; preferred: string; onEnded: () => void; onNext?: (() => void) | undefined }) {
  const router = useRouter();
  const goBack = () => router.navigate({ to: "/anime/$slug", params: { slug } });
  const qc = useQueryClient();
  const [pick, setPick] = useState<string | null>(null);
  // Server the user fixed manually; it carries over to the next episodes ("" = automatic cascade).
  const [sticky, setSticky] = useState("");
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const prefs = readPrefs();
    setSticky(isAvailableServer(prefs.serverPick) ? prefs.serverPick : "");
    setPick(rememberedServer(prefs.serverPick, ""));
    setRestored(true);
  }, []);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [at, setAt] = useState(0);
  const native = useQuery(nativeQuery(slug, anilistId, episode));
  // AnimeX is never abandoned while it is still answering; the grace period only orders the backups among themselves.
  const [slow, setSlow] = useState(false);

  const refreshNative = useServerFn(getNativeStream);
  // Each AnimeX link gets its own id, so one failing never discards a sibling with the same name.
  const nativeSrcs = useMemo<ZenSource[]>(() => { const seen = new Map<string, number>(); return native.data?.ok
    ? native.data.sources.map((s) => { const base = `${s.provider}:${s.language}`; const n = (seen.get(base) ?? 0) + 1; seen.set(base, n); return ({ id: n > 1 ? `${base}:${n}` : base, label: `${s.provider.toUpperCase()} · ${s.language === "dub" ? "Latino" : "Sub"}`, type: s.type, src: s.src, lang: s.language === "dub" ? "dub" : "sub", subtitles: s.subtitles }); })
    : []; }, [native.data]);
  const alive = (list: ZenSource[]) => list.filter((s) => !failed.has(s.id));
  const stateOf = (q: { isError: boolean; isPending: boolean; data?: { ok: boolean } | undefined }, list: ZenSource[], enabled: boolean): Tier["state"] =>
    q.isError || (q.data && !q.data.ok) || (q.data?.ok && !alive(list).length) ? "out" : q.data?.ok ? "ready" : enabled ? "pending" : "idle";

  const nativeState = stateOf(native, nativeSrcs, true);
  // TioAnime/LatamAnime look titles up from AniList themselves, so they still run when the AnimeX detail fails.
  // Each active provider is queried immediately, independently of other responses.


  // AnimeAV1 is listed from the start so its servers can be chosen manually right away.
  // Backups stay asleep while AnimeX (default) answers; they wake if it fails or is slow.
  const backups = backupsNeeded(nativeState, restored ? sticky : "");
  useEffect(() => { if (!backups) return; const t = window.setTimeout(() => setSlow(true), PROVIDER_PRIORITY_GRACE_MS); return () => window.clearTimeout(t); }, [backups]);
  const wantAnimes = backups;
  const animes = useQuery({ ...animesQuery(anilistId, episode), enabled: wantAnimes });
  const animesSrcs = useMemo<ZenSource[]>(() => animes.data?.ok ? sortAnimes(animes.data.sources).map((s) => ({ ...s, subtitles: [], burned: s.lang === "sub" })) : [], [animes.data]);
  const animesState = stateOf(animes, animesSrcs, wantAnimes);

  const wantTio = backups;
  const tio = useQuery({ ...tioQuery(title, anilistId, episode), enabled: wantTio });
  const tioSrcs = useMemo<ZenSource[]>(() => tio.data?.ok ? [{ id: TIO, label: "TioAnime (YourUpload)", type: "mp4", src: tio.data.src, lang: "sub", subtitles: [], burned: true }] : [], [tio.data]);
  const tioState = stateOf(tio, tioSrcs, wantTio);


  const wantLat = backups;
  const lat = useQuery({ ...latamQuery(title, anilistId, episode), enabled: wantLat });
  const latSrcs = useMemo<ZenSource[]>(() => lat.data?.ok ? lat.data.sources.map((s) => ({ ...s, subtitles: [], burned: s.lang === "sub" })) : [], [lat.data]);
  const latState = stateOf(lat, latSrcs, wantLat);

  const flow = useQuery({ ...aniflowQuery(anilistId, episode), enabled: backups });
  const flowSrcs = useMemo<ZenSource[]>(() => flow.data?.ok ? flow.data.sources : [], [flow.data]);
  const flowState = stateOf(flow, flowSrcs, backups);

  const tiers: Tier[] = [
    { key: "aniflow", name: "AniFlow", sources: flowSrcs, state: flowState },
    { key: "animex", name: "AnimeX", sources: nativeSrcs, state: nativeState },
    { key: "tio", name: "TioAnime", sources: tioSrcs, state: tioState },
    { key: "animes", name: "AnimeAV1", sources: animesSrcs, state: animesState },
    { key: "latam", name: "LatamAnime", sources: latSrcs, state: latState },
  ];
  const result = chooseSource(tiers, { pick, failed, slow, preferred, manualPick: sticky });
  const current = restored ? result.current : null;
  const waiting = result.waiting;
  // Lock in whatever started playing, so a slow AnimeX answer arriving later does not interrupt the backup.
  useEffect(() => { if (current) { if (current.id !== pick) setPick(current.id); setPref("lastServer", current.id); } }, [current?.id, pick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Selecting a provider while it loads locks its first resolved source thereafter.
  useEffect(() => {
    if (sticky.endsWith(":auto") && current) { setSticky(current.id); setPref("serverPick", current.id); }
  }, [sticky, current]);
  // Keep the same object while id/src are unchanged so re-renders never reload the video.
  const stableRef = useRef<ZenSource | null>(null);
  if (!current || !stableRef.current || stableRef.current.id !== current.id || stableRef.current.src !== current.src) stableRef.current = current;
  const source = stableRef.current;

  const placeholder = (t: Tier, id: string): ZenServer[] => t.sources.length ? t.sources.map((s) => ({ id: s.id, label: s.label, lang: s.lang })) : [{ id, label: t.name, lang: "sub", pending: t.state === "pending" }];
  const servers: ZenServer[] = [
    ...tiers.filter((t) => t.key === "animex").flatMap((t) => placeholder(t, "animex:auto")),
    ...tiers.filter((t) => t.key === "aniflow").flatMap((t) => placeholder(t, "aniflow:auto")),
    ...tiers.filter((t) => t.key === "tio").flatMap((t) => placeholder(t, TIO)).map((s) => ({ ...s, label: s.id === TIO ? "TioAnime (YourUpload)" : s.label })),
    ...tiers.filter((t) => t.key === "animes").flatMap((t) => placeholder(t, "animes:auto")),
    ...tiers.filter((t) => t.key === "latam").flatMap((t) => placeholder(t, "latam:sub")),
  ];
  if (sticky && !servers.some((s) => s.id === sticky)) servers.push({ id: sticky, label: sticky.replace(/[:_-]/g, " "), lang: "sub", pending: !!waiting });
  // Exact opening timestamps from AniSkip (community data, keyed by AniList id + episode).
  const skipQ = useQuery({
    queryKey: ["aniskip", anilistId, episode],
    staleTime: 86_400_000, retry: false,
    queryFn: async () => {
      // AniSkip is keyed by MyAnimeList id; AniList gives us the mapping.
      const m = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: "query($id:Int){Media(id:$id){idMal}}", variables: { id: anilistId } }) }).then((x) => x.json()).catch(() => null);
      const mal = m?.data?.Media?.idMal;
      if (!mal) return null;
      const r = await fetch(`https://api.aniskip.com/v2/skip-times/${mal}/${episode}?types=op&episodeLength=0`);
      if (!r.ok) return null;
      const j: any = await r.json();
      const op = j?.results?.find((x: any) => x.skipType === "op")?.interval;
      return op && op.endTime > op.startTime ? { start: Math.max(0, op.startTime), end: op.endTime } : null;
    },
  });
  const allOut = !source && tiers.every((t) => t.state === "out");
  // AnimeX confirmed the chapter has no video (trailers, shorts): say so at once instead of retrying.
  const noVideo = native.data?.ok === false && native.data.reason === "no-sources";
  // Every source stays inside the app's own player: when all fail, re-query providers for another round.
  const retryRound = useRef(0);
  useEffect(() => {
    if (!allOut || sticky || noVideo || retryRound.current >= 1) return;
    retryRound.current += 1;
    setFailed(new Set()); setPick(null);
    for (const q of [flow, animes, native, tio, lat]) if (q.isError || q.data?.ok === false) void q.refetch();
    // Every AnimeX link failed while playing: ask for new ones instead of reusing remembered links.
    if (native.data?.ok) void refreshNative({ data: { slug, anilistId, episode, fresh: true } }).then((v) => { if (v.ok) qc.setQueryData(nativeQuery(slug, anilistId, episode).queryKey, v); }).catch(() => {});
  }, [allOut, sticky]); // eslint-disable-line react-hooks/exhaustive-deps
  // A confirmed failed manual choice returns to automatic mode without a blocking warning.
  useEffect(() => {
    if (!restored || !sticky || waiting || source?.id === sticky || (sticky.endsWith(":auto") && source && tierOf(source.id) === tierOf(sticky))) return;
    setSticky(""); setPick(null); setPref("serverPick", "");
  }, [restored, sticky, waiting, source]);
  const exhausted = allOut && !sticky && (noVideo || retryRound.current >= 1);
  const loadingMsg = !waiting || waiting.key === "animex" ? "Cargando servidores…" : `Cambiando a ${waiting.name}…`;

  // Playback error or stall: mark the source as failed and let the waterfall pick the next one at the same second.
  const onFail = (t: number) => {
    setAt(t);
    if (!source) return;
    const id = source.id;
    setFailed((f) => new Set(f).add(id));
    setPick(null);
    if (sticky) { setSticky(""); setPref("serverPick", ""); }
  };
  const onPick = (id: string) => {
    if (!isAvailableServer(id)) return;
    if (id === "auto") { setSticky(""); setPref("serverPick", ""); setPref("lastServer", ""); setFailed(new Set()); setPick(null); return; }
    setSticky(id); setPref("serverPick", id);
    const el = document.querySelector<HTMLVideoElement>(".vp-video");
    setAt(el?.currentTime ?? 0);
    setFailed((f) => { const n = new Set(f); n.delete(id); return n; });
    setPick(id);
    const selectedTier = tiers.find((t) => t.sources.some((s) => s.id === id))?.key
      ?? tierOf(id);
    const query = selectedTier === "aniflow" ? flow : selectedTier === "animes" ? animes : selectedTier === "tio" ? tio : selectedTier === "latam" ? lat : native;
    if (query.isError || query.data?.ok === false) void query.refetch();
  };
  const warmNext = () => { if (nextEp) { void qc.prefetchQuery(nativeQuery(slug, anilistId, nextEp)); } };
  // Prepare the next chapter as soon as this one has a source, so tapping Next is instant.
  useEffect(() => { if (!nextEp || nativeState !== "ready") return; const t = window.setTimeout(warmNext, 1500); return () => window.clearTimeout(t); }, [nextEp, nativeState]); // eslint-disable-line react-hooks/exhaustive-deps


  return (
    <div className="ax-frame ax-frame-zen">
      <VideoPlayer title={`${title || slug.replace(/-/g, " ")} · Ep. ${episode}`} seriesTitle={title} poster={cover}
        source={source} servers={servers.filter((s) => isAvailableServer(s.id))} episodes={episodes} episode={episode} onEpisode={onEpisode} onBack={() => void goBack()} startAt={at}
        loadingMsg={loadingMsg} errorMsg={!source && (exhausted || (noVideo && slow && !sticky)) ? "Este capítulo aún no tiene video disponible." : null}
        onPickServer={onPick} autoServer={!sticky} selectedServer={sticky || source?.id || ""} onFail={onFail} onEnded={onEnded} onNext={onNext} onNearEnd={warmNext} skip={skipQ.data ?? null}
        onProgress={(t, d) => title && recordProgress({ slug, anilistId, title, cover, episode, position: t, duration: d })}
      />
    </div>
  );
}
