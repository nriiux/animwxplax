import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery } from "@tanstack/react-query";
import { getServer3Sources } from "@/lib/server3.functions";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, Play, Captions, Mic, House, LayoutGrid, Monitor } from "@/components/app-icons";
import { usePrefs } from "@/lib/prefs";
import { VideoShell } from "@/components/video-shell";
import { AniVellPlayer, EpisodeGridSheet } from "@/components/anivell-player";
import { episodeQuery } from "@/lib/catalog-query";
import { setEpStatus } from "@/lib/progress";
import { useT } from "@/lib/i18n";
import { SeriesInfo } from "@/components/series-info";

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

const S3 = -1;
const BLOCKED = /zilla-networks\.com|animeav1\.uns\.bio|voe\.sx/i;

function PlayerPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(episodeQuery(id));
  const all = useMemo(
    () =>
      [...(data?.playback_urls ?? [])]
        .filter((u) => /^https?:\/\//i.test(u) && !BLOCKED.test(u))
        .map((u) => ({ url: u.replace(/#av-lang=dub$/, ""), dub: /#av-lang=dub$/.test(u) }))
        .sort((a, b) => rank[kindOf(a.url)] - rank[kindOf(b.url)]),
    [data],
  );
  const hasDub = all.some((s) => s.dub);
  const hasSub = all.some((s) => !s.dub);
  const [lang, setLang] = useState<"sub" | "dub">("sub");
  useEffect(() => setLang(hasSub ? "sub" : "dub"), [id, hasSub]);
  const sources = useMemo(() => all.filter((s) => (lang === "dub" ? s.dub : !s.dub) || !(hasDub && hasSub)).map((s) => s.url), [all, lang, hasDub, hasSub]);
  useEffect(() => setActive((a) => (a === S3 ? S3 : 0)), [lang]);
  const prefs = usePrefs();
  const t = useT();
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  const [epsOpen, setEpsOpen] = useState(false);
  useEffect(() => { setActive((a) => (a === S3 ? S3 : 0)); setEpsOpen(false); }, [id]);
  useEffect(() => setEpStatus(id, "watching"), [id]);
  const finish = useCallback(() => setEpStatus(id, "done"), [id]);
  const [s3Idx, setS3Idx] = useState(0);
  useEffect(() => setS3Idx(0), [id, lang]);
  const s3Q = useQuery({ queryKey: ["server3", id], queryFn: ({ signal: _s }) => getServer3Sources({ data: { id } }), staleTime: 10 * 60_000, retry: 1 });
  const next = useCallback(() => {
    if (active === S3) { setS3Idx((i) => i + 1); return; }
    setActive((i) => (i + 1 < sources.length ? i + 1 : i));
  }, [sources.length, active]);

  if (!data)
    return (
      <VideoShell>
        <p className="catalog-note">Capítulo no encontrado.</p>
      </VideoShell>
    );
  const s3 = active === S3;
  const s3List = (s3Q.data?.sources ?? []);
  const s3Lang = s3List.filter((x) => x.lang === lang);
  const s3Pick = (s3Lang.length ? s3Lang : s3List)[s3Idx];
  const src = s3 ? s3Pick?.url : sources[active];
  const label = t.chapter(data.chapter);

  return (
    <VideoShell>
      <Link to="/" className="home-exit" aria-label="Inicio"><House aria-hidden="true" /> {t("home")}</Link>
      {src && kindOf(src) !== "embed" ? (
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
          {src ? <Player key={src} src={src} /> : s3 ? (
            <div className="player-empty">{s3Q.isLoading ? "Cargando Servidor 3…" : s3Q.isError || s3Q.data?.status === "error" ? <>Servidor 3 no responde. <button className="player-srv" onClick={() => { setS3Idx(0); void s3Q.refetch(); }}>Reintentar</button></> : "Servidor 3 no tiene este episodio."}</div>
          ) : <div className="player-empty">{t("noVideo")}</div>}
        </div>
      )}
      {src && kindOf(src) === "embed" && (data.episodes?.length ?? 0) > 1 && (
        <button className="player-chip avp-embed-eps" onClick={() => setEpsOpen(true)}><LayoutGrid aria-hidden="true" /> Episodios</button>
      )}
      {s3 && (s3Lang.length || s3List.length) > 1 && (
        <button className="player-chip" onClick={() => setS3Idx((i) => (i + 1) % (s3Lang.length || s3List.length))}><Monitor aria-hidden="true" /> Otra fuente ({s3Idx + 1}/{s3Lang.length || s3List.length})</button>
      )}
      {epsOpen && <EpisodeGridSheet episodes={data.episodes ?? []} currentId={id} currentSeason={data.season} onClose={() => setEpsOpen(false)} />}
      {(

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
          {(
            <div className="player-servers">
              {sources.map((s, i) => (
                <button key={s} className="player-srv" data-active={i === active} onClick={() => setActive(i)}>
                  <Monitor aria-hidden="true" />
                  <span>Servidor {i + 1}</span>
                </button>
              ))}
              <button className="player-srv" data-active={s3} onClick={() => { setS3Idx(0); setActive(S3); }}>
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
