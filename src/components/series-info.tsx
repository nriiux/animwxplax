import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarDays, Clapperboard, Code, Film, Layers, Sparkles, Star, Tv, User, X } from "lucide-react";
import { seriesInfoQuery } from "@/lib/catalog-query";

type Char = { id: string; name: string; native: string | null; image: string | null; age: string | null; gender: string | null; birthday: string | null; fields: [string, string][]; about: string | null };

const STATUS: Record<string, string> = { FINISHED: "Finalizado", RELEASING: "En emisión", NOT_YET_RELEASED: "Próximamente", CANCELLED: "Cancelado", HIATUS: "En pausa" };
const fmtDate = (d: string | number) => new Date(typeof d === "string" ? d + "T12:00:00" : d).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });

function useRing(src: string | null) {
  const [c, setC] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const cv = document.createElement("canvas"); cv.width = cv.height = 16;
        const x = cv.getContext("2d")!; x.drawImage(img, 0, 0, 16, 16);
        const d = x.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const w = (mx - mn) / 255 + 0.05; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w;
        }
        setC(`rgb(${(r / n) | 0} ${(g / n) | 0} ${(b / n) | 0})`);
      } catch { /* cross-origin blocked: keep app color */ }
    };
    img.src = src;
  }, [src]);
  return c;
}

function CharAvatar({ c, onOpen }: { c: Char; onOpen: () => void }) {
  const ring = useRing(c.image);
  return (
    <button className="si-char" onClick={onOpen} style={ring ? { ["--ring" as string]: ring } : undefined}>
      <span className="si-avatar">{c.image ? <img src={c.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <User aria-hidden="true" />}</span>
      <small>{c.name}</small>
    </button>
  );
}

function CharSheet({ c, onClose }: { c: Char; onClose: () => void }) {
  const [full, setFull] = useState(false);
  const ring = useRing(c.image);
  const facts: [string, string][] = [
    ...(c.age ? [["Edad", c.age] as [string, string]] : []),
    ...(c.gender ? [["Sexo", c.gender === "Male" ? "Masculino" : c.gender === "Female" ? "Femenino" : c.gender] as [string, string]] : []),
    ...(c.birthday ? [["Cumpleaños", c.birthday] as [string, string]] : []),
    ...c.fields.filter(([k]) => !/^(age|gender|birthday)$/i.test(k)),
  ];
  return (
    <div className="si-sheet" role="dialog" aria-modal="true" aria-label={c.name}>
      <button className="si-x" aria-label="Cerrar" onClick={onClose}><X /></button>
      <div className="si-sheet-body">
        <button className="si-big" style={ring ? { ["--ring" as string]: ring } : undefined} onClick={() => c.image && setFull(true)} aria-label="Ver imagen completa">
          {c.image ? <img src={c.image} alt={c.name} referrerPolicy="no-referrer" /> : <User aria-hidden="true" />}
        </button>
        <h2>{c.name}</h2>
        {c.native && <p className="si-native">{c.native}</p>}
        {facts.length > 0 && (
          <dl className="si-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        )}
        <h3><Sparkles aria-hidden="true" /> Historia y personalidad</h3>
        <p className="si-about">{c.about ?? "Las fuentes todavía no tienen más información sobre este personaje."}</p>
      </div>
      {full && c.image && (
        <div className="si-full" onClick={() => setFull(false)}>
          <button className="si-x" aria-label="Cerrar imagen" onClick={() => setFull(false)}><X /></button>
          <img src={c.image} alt={c.name} referrerPolicy="no-referrer" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}

export function SeriesInfo({ title, seasons, localEpisodes, fallbackCover }: { title: string; seasons: number; localEpisodes: number; fallbackCover: string | null }) {
  const { data, isLoading } = useQuery({ ...seriesInfoQuery(title), enabled: !!title });
  const [open, setOpen] = useState<Char | null>(null);
  if (isLoading) return <div className="si-skel" aria-hidden="true" />;
  const cover = data?.cover ?? fallbackCover;
  const next = data?.nextSeason
    ? data.nextSeason.date ? fmtDate(data.nextSeason.date) : "Anunciada, sin fecha confirmada"
    : "No confirmada";
  return (
    <section className="si">
      <div className="si-head">
        {cover ? <img className="si-cover" src={cover} alt="" referrerPolicy="no-referrer" /> : <div className="si-cover"><Film /></div>}
        <div className="si-head-text">
          <h2>{data?.title ?? title}</h2>
          <div className="si-badges">
            {data?.score != null && <span><Star aria-hidden="true" />{data.score.toFixed(1)}</span>}
            {data?.year && <span><CalendarDays aria-hidden="true" />{data.year}</span>}
            {data?.format && <span><Tv aria-hidden="true" />{data.format.replace(/_/g, " ")}</span>}
          </div>
          {data?.studio && <p className="si-studio"><Clapperboard aria-hidden="true" />{data.studio}</p>}
        </div>
      </div>
      {!!data?.genres.length && <div className="si-genres">{data.genres.slice(0, 6).map((g) => <span key={g}>{g}</span>)}</div>}
      {data?.description && <p className="si-desc">{data.description}</p>}

      {!!data?.characters.length && (
        <>
          <h3 className="si-h"><User aria-hidden="true" /> Protagonistas</h3>
          <div className="si-chars">{data.characters.map((c) => <CharAvatar key={c.id} c={c} onOpen={() => setOpen(c)} />)}</div>
        </>
      )}

      <h3 className="si-h"><Layers aria-hidden="true" /> Temporadas y episodios</h3>
      <dl className="si-stats">
        <div><dt>Temporadas</dt><dd>{seasons}</dd></div>
        <div><dt>Episodios totales</dt><dd>{data?.episodes ?? "—"}</dd></div>
        <div><dt>En la app</dt><dd>{localEpisodes}</dd></div>
        <div><dt>Estado</dt><dd>{data?.status ? STATUS[data.status] ?? data.status : "—"}</dd></div>
        {data?.nextEpisode && <div><dt>Próximo episodio</dt><dd>Ep. {data.nextEpisode.number} · {fmtDate(data.nextEpisode.at)}</dd></div>}
        <div><dt>Próxima temporada</dt><dd>{next}</dd></div>
      </dl>
      {data && <p className="si-src">Información de {data.source}</p>}

      <h3 className="si-h"><Code aria-hidden="true" /> Creador de la app</h3>
      <div className="si-dev">
        <video src="/profile.mp4" poster="/profile-poster.jpg" autoPlay loop muted playsInline preload="metadata" aria-label="Sam Takumi" />
        <div>
          <strong>Sam Takumi <BadgeCheck aria-label="Verified" /></strong>
          <p>Software developer and app creator focused on building clean, modern platforms for anime fans. Creating simple and accessible experiences to discover and watch anime for free.</p>
        </div>
      </div>
      {open && <CharSheet c={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
