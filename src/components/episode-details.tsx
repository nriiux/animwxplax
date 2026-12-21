import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, MoreVertical, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AnimeDetail, Episode } from "@/lib/animex";
export function EpisodeDetails({ anime, episode, info, slug }: { anime: AnimeDetail | undefined; episode: number; info: Episode | undefined; slug: string }) {
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [shared, setShared] = useState(false);
  useEffect(() => { setExpanded(false); setMenu(false); setShared(false); }, [slug, episode]);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: anime?.title ?? "AniVell", url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setShared(true); }
    } catch { /* Canceled sharing leaves playback unchanged. */ }
  };
  const synopsis = anime?.synopsis?.replace(/<[^>]*>/g, "").trim();
  const lang = [info?.hasDub && "Dob", (info?.hasSub ?? true) && "Sub"].filter(Boolean).join(" | ");
  return <section className="episode-details">
    <p className="episode-series">{anime?.title ?? " "}</p>
    <h1>E{episode} - {info?.title || `Episodio ${episode}`}</h1>
    <div className="episode-meta">{anime?.year && <span className="episode-year">{anime.year}</span>}<span>{lang}</span></div>
    <div className="episode-actions">
      <span className="episode-actions-space" />
      <Button variant="ghost" disabled aria-label="Descarga no disponible" title="Este servidor no ofrece descargas"><Download /></Button>
      <Button variant="ghost" aria-label="Más opciones" aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreVertical /></Button>
    </div>
    {menu && <div className="episode-more">
      <Button variant="ghost" onClick={() => void share()}><Share2 />{shared ? "Enlace copiado" : "Compartir episodio"}</Button>
      <Link to="/anime/$slug" params={{ slug }}>Ver información del anime</Link>
    </div>}
    {synopsis && <div className="episode-synopsis">
      <p id="episode-synopsis" data-expanded={expanded}>{synopsis}</p>
      <Button variant="ghost" aria-expanded={expanded} aria-controls="episode-synopsis" onClick={() => setExpanded(!expanded)}>{expanded ? "Leer menos" : "Leer más"}</Button>
    </div>}
  </section>;
}