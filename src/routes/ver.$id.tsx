import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { VideoShell } from "@/components/video-shell";
import { episodeQuery } from "@/lib/catalog-query";
import { setEpStatus } from "@/lib/progress";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/ver/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(episodeQuery(params.id)),
  head: ({ loaderData }) => {
    const t = `${loaderData?.content?.title ?? "AniVell"} · ${`Capítulo ${loaderData?.chapter ?? ""}`}`;
    return {
      meta: [
        { title: `${t} — AniVell` },
        { name: "description", content: `Watch ${t} on AniVell.` },
        { property: "og:title", content: `${t} — AniVell` },
        { property: "og:description", content: `Watch ${t} on AniVell.` },
        { property: "og:type", content: "video.episode" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  errorComponent: () => (
    <VideoShell>
      <p className="catalog-note">Could not load this episode.</p>
    </VideoShell>
  ),
  component: PlayerPage,
});

type Kind = "file" | "hls" | "embed";
const kindOf = (u: string): Kind =>
  /\.m3u8(\?|$)/i.test(u) ? "hls" : /\.(mp4|webm|ogg|mov)(\?|$)/i.test(u) ? "file" : "embed";
const rank: Record<Kind, number> = { file: 0, hls: 1, embed: 2 };

function PlayerPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(episodeQuery(id));
  const sources = useMemo(
    () =>
      [...(data?.playback_urls ?? [])]
        .filter((u) => /^https?:\/\//i.test(u))
        .sort((a, b) => rank[kindOf(a)] - rank[kindOf(b)]),
    [data],
  );
  const prefs = usePrefs();
  const t = useT();
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [id]);
  useEffect(() => setEpStatus(id, "watching"), [id]);
  const finish = useCallback(() => setEpStatus(id, "done"), [id]);
  const next = useCallback(() => setActive((i) => (i + 1 < sources.length ? i + 1 : i)), [sources.length]);

  if (!data)
    return (
      <VideoShell>
        <p className="catalog-note">Capítulo no encontrado.</p>
      </VideoShell>
    );
  const src = sources[active];
  const label = t.chapter(data.chapter);

  return (
    <VideoShell>
      {data.content && (
        <Link to="/contenido/$id" params={{ id: data.content.id }} className="back-link">
          <ChevronLeft aria-hidden="true" /> {data.content.title}
        </Link>
      )}
      <div className="player-frame">
        {src ? <Player key={src} src={src} poster={data.content?.cover_url ?? undefined} onFail={next} autoPlay={prefs.autoplay} onProgress={finish} onEnded={() => { finish(); if (prefs.autoNext && data.nextId) navigate({ to: "/ver/$id", params: { id: data.nextId } }); }} /> : (
          <div className="player-empty">{t("noVideo")}</div>
        )}
      </div>
      <div className="player-title">
        <h1>{label}</h1>
        <span>
          {data.season != null ? `S${data.season} · ` : ""}{label}
        </span>
      </div>
      {sources.length > 1 && (
        <div className="player-servers">
          {sources.map((s, i) => (
            <button key={s} className="player-chip" data-active={i === active} onClick={() => setActive(i)}>
              {t("server")} {i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="player-nav">
        {data.prevId ? <Link to="/ver/$id" params={{ id: data.prevId }}>{t("previous")}</Link> : <span>{t("previous")}</span>}
        {data.nextId ? <Link to="/ver/$id" params={{ id: data.nextId }} onClick={finish}>{t("next")}</Link> : <span>{t("next")}</span>}
      </div>
    </VideoShell>
  );
}

function Player({ src, poster, onFail, autoPlay, onEnded, onProgress }: { src: string; poster?: string | undefined; onFail: () => void; autoPlay: boolean; onEnded: () => void; onProgress: () => void }) {
  const kind = kindOf(src);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (kind !== "hls" || !v) return;
    if (v.canPlayType("application/vnd.apple.mpegurl")) {
      v.src = src;
      return;
    }
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled || !Hls.isSupported()) return;
      const h = new Hls({ manifestLoadingMaxRetry: 4, levelLoadingMaxRetry: 4, fragLoadingMaxRetry: 6 });
      let mediaRetry = 0;
      h.on(Hls.Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 2) return h.recoverMediaError();
        onFail();
      });
      h.loadSource(src);
      h.attachMedia(v);
      hls = h;
    });
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [src, kind, onFail]);

  if (kind === "embed")
    return (
      <iframe
        src={src}
        title="Video player"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
      />
    );
  return (
    <video
      ref={ref}
      src={kind === "file" ? src : undefined}
      poster={poster}
      controls
      playsInline
      autoPlay={autoPlay}
      onEnded={onEnded}
      onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration && v.currentTime / v.duration > 0.9) onProgress(); }}
      onError={onFail}
    />
  );
}
