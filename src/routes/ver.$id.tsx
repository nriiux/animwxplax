import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, Play, Captions, Mic, House, LayoutGrid, Monitor } from "@/components/app-icons";
import { usePrefs } from "@/lib/prefs";
import { VideoShell } from "@/components/video-shell";
import { AniVellPlayer, EpisodeGridSheet } from "@/components/anivell-player";
import { episodeQuery } from "@/lib/catalog-query";
import { setEpStatus } from "@/lib/progress";
import { useT } from "@/lib/i18n";
import { SeriesInfo } from "@/components/series-info";
import { useServerFn } from "@tanstack/react-start";
import { resolveServer3 } from "@/lib/server3.functions";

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

const BLOCKED = /zilla-networks\.com|animeav1\.uns\.bio|voe\.sx/i;
const TIO = /^https:\/\/(ok\.ru\/videoembed|www\.yourupload\.com\/embed)\//i;
const IS_TIO = /^https:\/\/v\.tioanime\.com\/embed\.php/i;

function PlayerPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(episodeQuery(id));
  const all = useMemo(() => {
    let urls = [...(data?.playback_urls ?? [])].filter((u) => /^https?:\/\//i.test(u) && !BLOCKED.test(u));
    // TioAnime: keep only its own players (the ones that work).
    if (urls.some((u) => IS_TIO.test(u))) urls = urls.filter((u) => TIO.test(u));
    return urls
      .map((u) => ({ url: u.replace(/#av-lang=dub$/, ""), dub: /#av-lang=dub$/.test(u) }))
      .sort((a, b) => rank[kindOf(a.url)] - rank[kindOf(b.url)]);
  }, [data]);
  const hasDub = all.some((s) => s.dub);
  const hasSub = all.some((s) => !s.dub);
  const [lang, setLang] = useState<"sub" | "dub">("sub");
  useEffect(() => setLang(hasSub ? "sub" : "dub"), [id, hasSub]);
  const sources = useMemo(() => all.filter((s) => (lang === "dub" ? s.dub : !s.dub) || !(hasDub && hasSub)).map((s) => s.url), [all, lang, hasDub, hasSub]);
  useEffect(() => setActive(0), [lang]);
  const prefs = usePrefs();
  const t = useT();
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  const [epsOpen, setEpsOpen] = useState(false);
  useEffect(() => { setActive(0); setEpsOpen(false); }, [id]);
  useEffect(() => setEpStatus(id, "watching"), [id]);
  const finish = useCallback(() => setEpStatus(id, "done"), [id]);
  const next = useCallback(() => setActive((i) => (i + 1 < sources.length ? i + 1 : i)), [sources.length]);

  const resolve3 = useServerFn(resolveServer3);
  const s3On = sources.length > 0 && active === sources.length;
  type S3 = { state: "idle" | "load" | "ok" | "embed" | "err"; srcs?: { src: string; hls: boolean }[]; embeds?: string[]; i?: number; error?: string };
  const [s3, setS3] = useState<S3>({ state: "idle" });
  useEffect(() => { setS3({ state: "idle" }); }, [id, lang]);
  useEffect(() => {
    if (!s3On || s3.state !== "idle") return;
    setS3({ state: "load" });
    resolve3({ data: { urls: sources.slice(0, 12) } })
      .then((r) => {
        if (!r.ok) return setS3({ state: "err", error: r.error });
        if (r.srcs.length) setS3({ state: "ok", srcs: r.srcs, embeds: r.embeds, i: 0 });
        else setS3({ state: "embed", embeds: r.embeds, i: 0 });
      })
      // Resolver unreachable: still play the stored embeds in-app.
      .catch(() => setS3({ state: "embed", embeds: sources, i: 0 }));
  }, [s3On, s3.state, sources, resolve3]);
  // Native candidate failed → next candidate → in-app embed fallback (never a dead screen).
  const fail3 = useCallback(() => setS3((p) => {
    const i = (p.i ?? 0) + 1;
    if (p.state === "ok" && p.srcs && i < p.srcs.length) return { ...p, i };
    const embeds = p.embeds?.length ? p.embeds : sources;
    return embeds.length ? { state: "embed", embeds, i: 0 } : { state: "err", error: "No hay fuentes disponibles para este capítulo." };
  }), [sources]);
  // Stall guard: if a native candidate doesn't start within 20 s, move on automatically.
  useEffect(() => {
    if (!s3On || s3.state !== "ok") return;
    let started = false;
    const onPlay = () => { started = true; };
    const vid = () => document.querySelector<HTMLVideoElement>(".avp video, video");
    const t0 = window.setTimeout(() => vid()?.addEventListener("loadeddata", onPlay, { once: true }), 50);
    const t = window.setTimeout(() => { const v = vid(); if (!started && !(v && v.readyState >= 2)) fail3(); }, 20000);
    return () => { clearTimeout(t0); clearTimeout(t); vid()?.removeEventListener("loadeddata", onPlay); };
  }, [s3On, s3.state, s3.i, fail3]);
  useEffect(() => {
    if (!s3On) return;
    const m = document.createElement("meta"); m.name = "referrer"; m.content = "no-referrer";
    document.head.appendChild(m);
    return () => m.remove();
  }, [s3On]);
  const s3cur = s3.state === "ok" ? s3.srcs?.[s3.i ?? 0] : undefined;
  const s3src = s3cur?.src;
  const s3embed = s3.state === "embed" ? s3.embeds?.[0] : undefined;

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
      <Link to="/" className="home-exit" aria-label="Inicio"><House aria-hidden="true" /> {t("home")}</Link>
      {s3On ? (
        s3.state === "ok" && s3src ? (
          <AniVellPlayer
            key={s3src}
            episodeId={id}
            src={s3src}
            isHls={!!s3cur?.hls}
            poster={data.content?.cover_url ?? undefined}
            title={`${data.content?.title ?? ""}${data.season != null ? ` · T${data.season}` : ""} · ${label}`}
            episodes={data.episodes ?? []}
            currentSeason={data.season}
            autoPlay={prefs.autoplay}
            onFail={fail3}
            onNearEnd={finish}
            onEnded={() => { finish(); if (prefs.autoNext && data.nextId) navigate({ to: "/ver/$id", params: { id: data.nextId } }); }}
          />
        ) : s3embed ? (
          <div className="player-frame player-big">
            <Player key={s3embed} src={s3embed} />
          </div>
        ) : (
          <div className="player-frame player-big">
            <div className="player-empty">{s3.state === "err" ? s3.error : "Cargando Servidor 3…"}</div>
          </div>
        )
      ) : src && kindOf(src) !== "embed" ? (
        <AniVellPlayer
          key={src}
          episodeId={id}
          src={src}
          isHls={kindOf(src) === "hls"}
          poster={data.content?.cover_url ?? undefined}
          title={`${lang === "dub" && hasDub ? "[Doblaje] " : ""}${data.content?.title ?? ""}${data.season != null ? ` · T${data.season}` : ""} · ${label}`}
          episodes={data.episodes ?? []}
          currentSeason={data.season}
          autoPlay={prefs.autoplay}
          onFail={next}
          onNearEnd={finish}
          onEnded={() => { finish(); if (prefs.autoNext && data.nextId) navigate({ to: "/ver/$id", params: { id: data.nextId } }); }}
        />
      ) : (
        <div className="player-frame player-big">
          {src ? <Player key={src} src={src} /> : <div className="player-empty">{t("noVideo")}</div>}
        </div>
      )}
      {!s3On && src && kindOf(src) === "embed" && (data.episodes?.length ?? 0) > 1 && (
        <button className="player-chip avp-embed-eps" onClick={() => setEpsOpen(true)}><LayoutGrid aria-hidden="true" /> Episodios</button>
      )}
      {epsOpen && <EpisodeGridSheet episodes={data.episodes ?? []} currentId={id} currentSeason={data.season} onClose={() => setEpsOpen(false)} />}
      {(sources.length > 0 || hasDub) && (
        <div className="player-panel">
          {hasDub && hasSub && (
            <div className="player-lang" role="tablist">
              <button role="tab" aria-selected={lang === "sub"} data-active={lang === "sub"} onClick={() => setLang("sub")}>
                <Captions aria-hidden="true" /> Sub
              </button>
              <button role="tab" aria-selected={lang === "dub"} data-active={lang === "dub"} onClick={() => setLang("dub")}>
                <Mic aria-hidden="true" /> Dub
              </button>
            </div>
          )}
          {hasDub && !hasSub && <div className="player-lang-note"><Mic aria-hidden="true" /> Dub</div>}
          {sources.length > 0 && (
            <div className="player-servers">
              {sources.map((s, i) => (
                <button key={s} className="player-srv" data-active={i === active} onClick={() => setActive(i)}>
                  <Monitor aria-hidden="true" />
                  <span>Servidor {i + 1}</span>
                </button>
              ))}
              <button className="player-srv" data-active={s3On} onClick={() => { setActive(sources.length); if (s3.state === "err") setS3({ state: "idle" }); }}>
                <Monitor aria-hidden="true" />
                <span>Servidor 3</span>
              </button>
            </div>
          )}
        </div>
      )}
      <div className="player-nav">
        {data.prevId ? <Link to="/ver/$id" params={{ id: data.prevId }}><ChevronLeft aria-hidden="true" />{t("previous")}</Link> : <span><ChevronLeft aria-hidden="true" />{t("previous")}</span>}
        {data.nextId ? <Link className="pn-next" to="/ver/$id" params={{ id: data.nextId }} onClick={finish}><Play fill="currentColor" strokeWidth={0} aria-hidden="true" />{t("next")}</Link> : <span className="pn-next"><Play fill="currentColor" strokeWidth={0} aria-hidden="true" />{t("next")}</span>}
      </div>
      <div className="player-title">
        <span className="pt-kicker">{data.season != null ? `Temporada ${data.season} · ` : ""}{label}</span>
        <h1>{data.content?.title ?? label}</h1>
      </div>
      {data.content?.title && <SeriesInfo title={data.content.title} seasons={Math.max(1, new Set((data.episodes ?? []).map((e) => e.season ?? 1)).size)} localEpisodes={data.episodes?.length ?? 0} fallbackCover={data.content.cover_url ?? null} />}
    </VideoShell>
  );
}



function Player({ src }: { src: string }) {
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
}
