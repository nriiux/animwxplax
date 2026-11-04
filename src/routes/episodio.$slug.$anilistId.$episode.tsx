import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, House, Monitor, AlertCircle } from "@/components/app-icons";
import { AxError, Skel } from "@/components/animex-ui";
import { animeQuery, AnimexError, embedUrl, pickEmbed, streamQuery, type Embed } from "@/lib/animex";
import { recordProgress } from "@/lib/animex-store";
import { getNativeStream, type NativeSource } from "@/lib/animex.functions";
import { usePrefs } from "@/lib/prefs";
import { resolveAniPm, resolveDesu } from "@/lib/external-servers";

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
    void context.queryClient.prefetchQuery(streamQuery(params.slug, Number(params.anilistId), Number(params.episode)));
  },
  component: EpisodePage,
});

const NO_SOURCES = "No hay servidores disponibles en español para este episodio en este momento. Vuelve a intentarlo más tarde.";
const LANG_LABEL: Record<string, string> = { sub: "Subtitulado", dub: "Doblado" };

function EpisodePage() {
  const { slug, anilistId: idStr, episode: epStr } = Route.useParams();
  const anilistId = Number(idStr), episode = Number(epStr);
  const router = useRouter();
  const prefs = usePrefs();
  const anime = useQuery(animeQuery(slug));
  const stream = useQuery(streamQuery(slug, anilistId, episode));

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
        {prefs.playerMode === "native"
          ? (stream.isPending ? <Skel className="ax-skel-video" /> :
            noSources ? <Unavailable /> :
            stream.isError ? <div className="ax-stage-msg"><AxError error={stream.error} onRetry={() => stream.refetch()} /></div> :
            !stream.data.embeds.length ? <Unavailable /> :
            <NativePlayer key={`${anilistId}-${episode}`} slug={slug} anilistId={anilistId} episode={episode} title={anime.data?.title ?? ""} cover={anime.data?.cover ?? ""} preferred={prefs.server} onEnded={() => next && prefs.autoNext && go(next.number)} />)
          // The web player starts loading immediately; server list arrives in parallel.
          // Desu and ani.pm stay available as backups even when AnimeX has no sources.
          : <EmbedPlayer key={`${anilistId}-${episode}`} embeds={stream.data?.embeds} loadingServers={stream.isPending} primaryMissing={noSources || (stream.isSuccess && !stream.data.embeds.length)} slug={slug} anilistId={anilistId} episode={episode} title={anime.data?.title ?? ""} titlePending={anime.isPending} preferred={prefs.server} />}
      </div>

      <div className="ax-player-info">
        <small>Episodio {episode}{epList.length ? ` de ${epList.length}` : ""}</small>
        <h1>{anime.data?.title ?? " "}</h1>
        {epInfo?.title && <p>{epInfo.title}</p>}
      </div>

      {epList.length > 1 && (
        <section className="ax-section ax-player-eps">
          <h2 className="home-row-title">Episodios</h2>
          <div className="ax-ep-pills">
            {epList.map((e) => (
              <button key={e.number} type="button" data-on={e.number === episode} onClick={() => go(e.number)}>{e.number}</button>
            ))}
          </div>
        </section>
      )}
    </div>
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

type Ext = "desu" | "anipm";
const EXT_CHIPS: { id: Ext; label: string }[] = [{ id: "desu", label: "DESU" }, { id: "anipm", label: "ANI.PM (OFICIAL)" }];
const EXT_MSG: Record<Ext, string> = {
  desu: "El servidor Desu no está disponible para este capítulo. Por favor selecciona otro servidor.",
  anipm: "Este capítulo no está disponible en el servidor ani.pm. Por favor selecciona otro servidor.",
};

function EmbedPlayer({ embeds, loadingServers, primaryMissing, slug, anilistId, episode, title, titlePending, preferred }: { embeds: Embed[] | undefined; loadingServers: boolean; primaryMissing: boolean; slug: string; anilistId: number; episode: number; title: string; titlePending: boolean; preferred: string }) {
  // null = let the API pick its default server, so the video can start before the server list is known.
  const [choice, setChoice] = useState<{ provider: string; lang: string } | null>(null);
  // Backup servers; choosing an AnimeX chip again clears this and restores the previous video.
  // Desu is the default server; if it has nothing, fall back automatically (AnimeX, then ani.pm).
  const [ext, setExt] = useState<Ext | null>("desu");
  const [auto, setAuto] = useState(true);
  const [extLang, setExtLang] = useState<"sub" | "dub">("sub");
  const extQ = useQuery({
    queryKey: ["ext-server", ext, slug, anilistId, episode],
    queryFn: () => (ext === "desu" ? resolveDesu(slug, episode, title) : resolveAniPm(anilistId, episode, title)),
    enabled: ext !== null,
    staleTime: 3 * 60_000,
    retry: false,
  });
  // The title-based lookup needs the anime name; retry once when it arrives, without reloading a working video.
  const triedTitle = useRef(title !== "");
  useEffect(() => {
    if (title && !triedTitle.current) { triedTitle.current = true; if (extQ.isError) void extQ.refetch(); }
  }, [title, extQ]);
  useEffect(() => {
    if (!auto || !extQ.isError || extQ.isFetching || (!triedTitle.current && titlePending)) return;
    if (ext === "desu" && !primaryMissing && !loadingServers) { setAuto(false); setExt(null); }
    else if (ext === "desu" && primaryMissing) setExt("anipm");
    else if (ext === "anipm") setAuto(false);
  }, [auto, ext, extQ.isError, extQ.isFetching, titlePending, primaryMissing, loadingServers]);
  const list = embeds ?? [];
  const langs = [...new Set(list.map((e) => e.language))];
  // Before the user picks, the iframe shows the API default server — highlight that one.
  const apiDefault = list.find((e) => e.default) ?? list[0];
  const lang = choice?.lang ?? apiDefault?.language ?? "";
  const provider = choice?.provider ?? apiDefault?.providerId ?? "";
  const pool = list.filter((e) => e.language === lang);
  // Keep the first iframe URL stable (no reload when the server list arrives), unless the user picks another.
  const [initial] = useState(() => embedUrl(slug, anilistId, episode));
  const src = choice ? embedUrl(slug, anilistId, episode, choice.provider, choice.lang) : initial;
  const pickLang = (l: string) => { setAuto(false); setExt(null); setChoice({ lang: l, provider: pickEmbed(list, preferred, l)?.providerId ?? provider }); };
  const pickChip = (id: string) => {
    setAuto(false);
    if (id === "desu" || id === "anipm") { setExt(id); setExtLang("sub"); return; }
    setExt(null);
    setChoice({ provider: id, lang });
  };

  const extTracks = extQ.data?.tracks ?? [];
  const extTrack = extTracks.find((t) => t.lang === extLang) ?? extTracks[0];
  const chips = [...(primaryMissing ? [] : pool.map((e) => ({ id: e.providerId, label: e.name.toUpperCase() }))), ...EXT_CHIPS];
  const current = ext ?? (primaryMissing ? "" : provider);

  let frame: ReactNode;
  if (ext) {
    frame = extQ.isError && !extQ.isFetching && !auto ? (
      <div className="ax-stage-msg ax-unavailable">
        <AlertCircle aria-hidden="true" />
        <strong>Servidor no disponible</strong>
        <p>{EXT_MSG[ext]}</p>
        {!primaryMissing && <button type="button" className="ax-ext-back" onClick={() => setExt(null)}>Volver al servidor anterior</button>}
      </div>
    ) : extTrack ? (
      <iframe key={extTrack.url} src={extTrack.url} title="Reproductor" allow={extQ.data?.allow} allowFullScreen />
    ) : <Skel className="ax-skel-video" />;
  } else if (primaryMissing) {
    frame = <Unavailable />;
  } else {
    frame = <iframe key={src} src={src} title="Reproductor" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="no-referrer" />;
  }

  return (
    <>
      <div className="ax-frame">{frame}</div>
      <div className="ax-controls">
        {ext ? (
          extTracks.length > 1 && (
            <div className="ax-seg ax-seg-sm">
              {extTracks.map((t) => <button key={t.lang} type="button" data-on={t.lang === extTrack?.lang} onClick={() => setExtLang(t.lang)}>{LANG_LABEL[t.lang]}</button>)}
            </div>
          )
        ) : !loadingServers && !primaryMissing && langs.length > 1 && (
          <div className="ax-seg ax-seg-sm">
            {langs.map((l) => <button key={l} type="button" data-on={l === lang} onClick={() => pickLang(l)}>{LANG_LABEL[l] ?? l}</button>)}
          </div>
        )}
        {loadingServers && !ext && <Skel className="ax-skel-line" />}
        <ServerChips items={loadingServers ? EXT_CHIPS : chips} current={current} onPick={pickChip} />
      </div>
    </>
  );
}

function NativePlayer({ slug, anilistId, episode, title, cover, preferred, onEnded }: { slug: string; anilistId: number; episode: number; title: string; cover: string; preferred: string; onEnded: () => void }) {
  const fetchNative = useServerFn(getNativeStream);
  const q = useQuery({ queryKey: ["animex", "native", slug, anilistId, episode], queryFn: () => fetchNative({ data: { slug, anilistId, episode } }), staleTime: 4 * 60_000, retry: 1 });
  const [pick, setPick] = useState<string | null>(null);
  if (q.isPending) return <Skel className="ax-skel-video" />;
  if (q.isError) return <div className="ax-stage-msg"><AxError error={q.error} onRetry={() => q.refetch()} /></div>;
  if (!q.data.ok) return q.data.reason === "no-sources" ? <Unavailable /> : <div className="ax-stage-msg"><AxError error={new Error(q.data.message)} onRetry={() => q.refetch()} /></div>;
  const sources = q.data.sources;
  const id = (s: NativeSource) => `${s.provider}:${s.language}`;
  const cur = sources.find((s) => id(s) === pick) ?? sources.find((s) => s.provider.toLowerCase() === preferred) ?? sources[0]!;
  return (
    <>
      <NativeVideo key={id(cur)} source={cur} poster={cover} onProgress={(t, d) => title && recordProgress({ slug, anilistId, title, cover, episode, position: t, duration: d })} onEnded={onEnded} />
      <div className="ax-controls">
        <ServerChips items={sources.map((s) => ({ id: id(s), label: `${s.provider.toUpperCase()} · ${s.language === "dub" ? "DUB" : "SUB"}` }))} current={id(cur)} onPick={setPick} />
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
        poster={poster || undefined}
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
