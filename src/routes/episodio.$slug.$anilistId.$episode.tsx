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
import { useQueryClient } from "@tanstack/react-query";
import { ZenPlayer, type ZenServer, type ZenSource } from "@/components/zen-player";
import { latamQuery, nativeQuery, tioQuery } from "@/lib/zen-queries";
import { SeasonList } from "@/components/season-list";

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
        {prefs.player !== "web"
          ? <ZenHost key={`${anilistId}-${episode}`} slug={slug} anilistId={anilistId} episode={episode} title={anime.data?.title ?? ""} cover={anime.data?.cover ?? ""} nextEp={next?.number} preferred={prefs.server} onNext={next ? () => go(next.number) : undefined} onEnded={() => next && prefs.autoNext && go(next.number)} />
          : prefs.playerMode === "native"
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
      <SeasonList slug={slug} />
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

const TIO = "tioanime";

/** ZenPlayer host: AnimeX direct sources first (default), TioAnime (YourUpload MP4) as manual and automatic backup. */
function ZenHost({ slug, anilistId, episode, title, cover, nextEp, preferred, onEnded, onNext }: { slug: string; anilistId: number; episode: number; title: string; cover: string; nextEp: number | undefined; preferred: string; onEnded: () => void; onNext?: (() => void) | undefined }) {
  const qc = useQueryClient();
  const native = useQuery(nativeQuery(slug, anilistId, episode));
  const [pick, setPick] = useState<string | null>(null);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [at, setAt] = useState(0);
  const sources: ZenSource[] = native.data?.ok
    ? native.data.sources.map((s) => ({ id: `${s.provider}:${s.language}`, label: `${s.provider.toUpperCase()} · ${s.language === "dub" ? "Latino" : "Sub"}`, type: s.type, src: s.src, lang: s.language === "dub" ? "dub" : "sub", subtitles: s.subtitles }))
    : [];
  const primaryDown = native.isError || (native.data && !native.data.ok) || (sources.length > 0 && sources.every((s) => failed.has(s.id)));
  // AnimeX taking more than 20 s to answer also triggers the backup.
  const [slow, setSlow] = useState(false);
  useEffect(() => { if (!native.isPending) return; const t = window.setTimeout(() => setSlow(true), 8_000); return () => window.clearTimeout(t); }, [native.isPending]);
  const wantTio = pick === TIO || !!primaryDown || (slow && native.isPending);
  const tio = useQuery({ ...tioQuery(title, anilistId, episode), enabled: !!title && wantTio });

  const tioSrc: ZenSource | null = tio.data?.ok ? { id: TIO, label: "TioAnime (YourUpload)", type: "mp4", src: tio.data.src, lang: "sub", subtitles: [], burned: true } : null;
  const ok = sources.filter((s) => !failed.has(s.id));
  // LatamAnime: automatic second backup when TioAnime lacks the episode, or manual pick.
  const tioOut = wantTio && (tio.isError || (tio.data && !tio.data.ok) || failed.has(TIO));
  const wantLat = !!pick?.startsWith("latam:") || !!tioOut;
  const lat = useQuery({ ...latamQuery(title, anilistId, episode), enabled: !!title && wantLat });
  const latSrcs: ZenSource[] = lat.data?.ok ? lat.data.sources.filter((s) => !failed.has(s.id)).map((s) => ({ ...s, subtitles: [], burned: s.lang === "sub" })) : [];
  let current: ZenSource | null = null;
  if (pick?.startsWith("latam:")) current = latSrcs.find((s) => s.id === pick) ?? latSrcs[0] ?? null;
  else if (pick === TIO || (wantTio && pick === null) || (pick !== null && failed.has(pick) && !ok.length)) current = tioSrc;
  else current = ok.find((s) => s.id === pick) ?? ok.find((s) => s.id.startsWith(preferred + ":")) ?? ok[0] ?? null;
  if (!current && pick !== TIO && !ok.length && primaryDown) current = tioSrc;
  if (tioOut && (!current || current.id === TIO) && !pick?.startsWith("latam:")) current = latSrcs.find((s) => s.lang === "sub") ?? latSrcs[0] ?? null;

  const servers: ZenServer[] = [...sources.map((s) => ({ id: s.id, label: s.label, lang: s.lang })), { id: TIO, label: "TioAnime (YourUpload)", lang: "sub", pending: wantTio && tio.isFetching }, ...(latSrcs.length ? latSrcs.map((s) => ({ id: s.id, label: s.label, lang: s.lang })) : [{ id: "latam:sub", label: "LatamAnime", lang: "sub" as const, pending: wantLat && lat.isFetching }]), { id: "desu", label: "Desu", lang: "sub" }, { id: "anipm", label: "ani.pm (Oficial)", lang: "sub" }];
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
  const [ext, setExt] = useState<Ext | null>(null);
  const extQ = useQuery({
    queryKey: ["ext-server", ext, slug, anilistId, episode],
    queryFn: () => (ext === "desu" ? resolveDesu(slug, episode, title) : resolveAniPm(anilistId, episode, title)),
    enabled: ext !== null, staleTime: 3 * 60_000, retry: false,
  });
  const tioDead = tio.data && !tio.data.ok;
  const latDead = !wantLat || lat.isError || (lat.data && (!lat.data.ok || !latSrcs.length));
  const errorMsg = current || !(tioDead || tio.isError || pick?.startsWith("latam:")) || !latDead ? null
    : primaryDown ? "Este episodio no está disponible en ningún servidor por ahora. Prueba más tarde."
    : pick === TIO ? (tio.data && !tio.data.ok ? tio.data.message : "TioAnime no respondió.") + " Elige otro servidor en la tuerca." : null;
  const loadingMsg = wantLat ? "Cambiando a LatamAnime…" : wantTio ? "Cambiando a TioAnime…" : "Cargando servidores…";

  const onFail = (t: number) => {
    setAt(t);
    if (!current) return;
    if (current.id === TIO || current.id.startsWith("latam:")) { const id = current.id; setFailed((f) => new Set(f).add(id)); return; }
    setFailed((f) => new Set(f).add(current!.id));
    const nextOk = ok.find((s) => s.id !== current!.id);
    setPick(nextOk ? nextOk.id : TIO);
  };
  const onPick = (id: string) => {
    if (id === "desu" || id === "anipm") { setExt(id); return; }
    setExt(null);
    if (id === current?.id) return;
    const el = document.querySelector<HTMLVideoElement>(".zen-video");
    setAt(el?.currentTime ?? 0);
    setFailed((f) => { const n = new Set(f); n.delete(id); return n; });
    setPick(id);
  };
  const warmNext = () => { if (nextEp) void qc.prefetchQuery(nativeQuery(slug, anilistId, nextEp)); };

  if (ext) {
    const track = extQ.data?.tracks[0];
    return (
      <>
        <div className="ax-frame">
          {extQ.isError ? <div className="ax-stage-msg ax-unavailable"><AlertCircle aria-hidden="true" /><strong>Servidor no disponible</strong><p>{EXT_MSG[ext]}</p></div>
            : track ? <iframe key={track.url} src={track.url} title="Reproductor" allow={extQ.data?.allow} allowFullScreen />
            : <Skel className="ax-skel-video" />}
        </div>
        <div className="ax-controls">
          <ServerChips items={[{ id: "zen", label: "ANIMEX" }, ...EXT_CHIPS]} current={ext} onPick={(id) => setExt(id === "zen" ? null : (id as Ext))} />
        </div>
      </>
    );
  }

  return (
    <div className="ax-frame ax-frame-zen">
      <ZenPlayer
        source={current && failed.has(current.id) ? null : current} servers={servers} poster={cover} startAt={at}
        loadingMsg={loadingMsg} errorMsg={errorMsg ?? (failed.has(TIO) && current?.id === TIO ? "TioAnime no pudo reproducir este episodio. Elige otro servidor." : null)}
        onPickServer={onPick} onFail={onFail} onEnded={onEnded} onNext={onNext} onNearEnd={warmNext} skip={skipQ.data ?? null}
        onProgress={(t, d) => title && recordProgress({ slug, anilistId, title, cover, episode, position: t, duration: d })}
      />
    </div>
  );
}
