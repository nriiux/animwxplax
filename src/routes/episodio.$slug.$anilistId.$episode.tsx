import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, House, Monitor, AlertCircle } from "@/components/app-icons";
import { AxError, Skel } from "@/components/animex-ui";
import { animeQuery, AnimexError, embedUrl, pickEmbed, streamQuery, type Embed } from "@/lib/animex";
import { recordProgress } from "@/lib/animex-store";
import { getNativeStream, type NativeSource } from "@/lib/animex.functions";
import { setPref, usePrefs } from "@/lib/prefs";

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
  const prev = idx > 0 ? epList[idx - 1] : undefined;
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
        <div className="ax-player-mode" role="radiogroup" aria-label="Reproductor">
          <button type="button" role="radio" aria-checked={prefs.playerMode === "embed"} data-on={prefs.playerMode === "embed"} onClick={() => setPref("playerMode", "embed")}>Web</button>
          <button type="button" role="radio" aria-checked={prefs.playerMode === "native"} data-on={prefs.playerMode === "native"} onClick={() => setPref("playerMode", "native")}>Nativo</button>
        </div>
        <Link to="/" className="ax-back ax-back-inline" aria-label="Inicio"><House strokeWidth={2.4} /></Link>
      </header>

      <div className="ax-stage">
        {stream.isPending ? <Skel className="ax-skel-video" /> :
          noSources ? <Unavailable /> :
          stream.isError ? <div className="ax-stage-msg"><AxError error={stream.error} onRetry={() => stream.refetch()} /></div> :
          !stream.data.embeds.length ? <Unavailable /> :
          prefs.playerMode === "native"
            ? <NativePlayer key={`${anilistId}-${episode}`} slug={slug} anilistId={anilistId} episode={episode} title={anime.data?.title ?? ""} cover={anime.data?.cover ?? ""} preferred={prefs.server} onEnded={() => next && prefs.autoNext && go(next.number)} />
            : <EmbedPlayer embeds={stream.data.embeds} slug={slug} anilistId={anilistId} episode={episode} preferred={prefs.server} />}
      </div>

      <nav className="ax-ep-nav">
        <button type="button" className="ax-nav-btn" disabled={!prev} onClick={() => prev && go(prev.number)}><ChevronLeft strokeWidth={2.6} />Anterior</button>
        <button type="button" className="ax-nav-btn" disabled={!next} onClick={() => next && go(next.number)}>Siguiente<ChevronRight strokeWidth={2.6} /></button>
      </nav>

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

function EmbedPlayer({ embeds, slug, anilistId, episode, preferred }: { embeds: Embed[]; slug: string; anilistId: number; episode: number; preferred: string }) {
  const langs = [...new Set(embeds.map((e) => e.language))];
  const [lang, setLang] = useState(() => pickEmbed(embeds, preferred)?.language ?? langs[0] ?? "sub");
  const pool = embeds.filter((e) => e.language === lang);
  const [provider, setProvider] = useState(() => pickEmbed(embeds, preferred, lang)?.providerId ?? "koto");
  useEffect(() => {
    if (!pool.some((e) => e.providerId === provider)) setProvider(pickEmbed(embeds, preferred, lang)?.providerId ?? provider);
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="ax-frame">
        <iframe
          key={`${provider}-${lang}-${episode}`}
          src={embedUrl(slug, anilistId, episode, provider, lang)}
          title="Reproductor"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="ax-controls">
        {langs.length > 1 && (
          <div className="ax-seg ax-seg-sm">
            {langs.map((l) => <button key={l} type="button" data-on={l === lang} onClick={() => setLang(l)}>{LANG_LABEL[l] ?? l}</button>)}
          </div>
        )}
        <ServerChips items={pool.map((e) => ({ id: e.providerId, label: e.name.toUpperCase() }))} current={provider} onPick={setProvider} />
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
