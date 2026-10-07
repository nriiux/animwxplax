import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { VideoShell } from "@/components/video-shell";
import { episodeQuery } from "@/lib/catalog-query";

export const Route = createFileRoute("/ver/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(episodeQuery(params.id)),
  head: ({ loaderData }) => {
    const t = `${loaderData?.content?.title ?? "Episode"} · ${loaderData?.title ?? `Episode ${loaderData?.number ?? ""}`}`;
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
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [id]);
  const next = useCallback(() => setActive((i) => (i + 1 < sources.length ? i + 1 : i)), [sources.length]);

  if (!data)
    return (
      <VideoShell>
        <p className="catalog-note">Episode not found.</p>
      </VideoShell>
    );
  const src = sources[active];
  const label = data.title || `Episode ${data.number ?? data.sort_order + 1}`;

  return (
    <VideoShell>
      {data.content && (
        <Link to="/contenido/$id" params={{ id: data.content.id }} className="back-link">
          <ChevronLeft aria-hidden="true" /> {data.content.title}
        </Link>
      )}
      <div className="player-frame">
        {src ? <Player key={src} src={src} poster={data.content?.cover_url ?? undefined} onFail={next} autoPlay={prefs.autoplay} onEnded={() => prefs.autoNext && data.nextId && navigate({ to: "/ver/$id", params: { id: data.nextId } })} /> : (
          <div className="player-empty">No playable video was found for this episode yet. It will appear after the next sync.</div>
        )}
      </div>
      <div className="player-title">
        <h1>{label}</h1>
        <span>
          {data.season != null ? `Season ${data.season} · ` : ""}Episode {data.number ?? data.sort_order + 1}
        </span>
      </div>
      {sources.length > 1 && (
        <div className="player-servers">
          {sources.map((s, i) => (
            <button key={s} className="player-chip" data-active={i === active} onClick={() => setActive(i)}>
              Server {i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="player-nav">
        {data.prevId ? <Link to="/ver/$id" params={{ id: data.prevId }}>Previous</Link> : <span>Previous</span>}
        {data.nextId ? <Link to="/ver/$id" params={{ id: data.nextId }}>Next</Link> : <span>Next</span>}
      </div>
    </VideoShell>
  );
}

function Player({ src, poster, onFail, autoPlay, onEnded }: { src: string; poster?: string | undefined; onFail: () => void; autoPlay: boolean; onEnded: () => void }) {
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
      const h = new Hls();
      h.on(Hls.Events.ERROR, (_e, d) => d.fatal && onFail());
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
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-presentation"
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
      onError={onFail}
    />
  );
}
