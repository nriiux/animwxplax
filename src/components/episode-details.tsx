import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Download, MoreVertical, ThumbsDown, ThumbsUp, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AnimeDetail, Episode } from "@/lib/animex";
import { getReactions, setReaction } from "@/lib/reactions.functions";
import { applyVote, formatCount, toggleVote, type ReactionSummary } from "@/lib/reactions";

const DEVICE_KEY = "anivell:device";
const EMPTY: ReactionSummary = { likes: 0, dislikes: 0, mine: null };
/** Anonymous per-device id, so one phone holds one vote per episode without an account. */
function deviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch { return null; }
}

export function EpisodeDetails({ anime, episode, info, slug }: { anime: AnimeDetail | undefined; episode: number; info: Episode | undefined; slug: string }) {
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [shared, setShared] = useState(false);
  const [device, setDevice] = useState<string | null>(null);
  useEffect(() => setDevice(deviceId()), []);
  useEffect(() => { setExpanded(false); setMenu(false); setShared(false); }, [slug, episode]);
  const qc = useQueryClient();
  const load = useServerFn(getReactions), save = useServerFn(setReaction);
  const queryKey = ["episode-reactions", slug, episode, device] as const;
  const reactions = useQuery({ queryKey, queryFn: () => load({ data: { slug, episode, device: device ?? "" } }), enabled: device !== null, staleTime: 60_000 });
  const summary = reactions.data ?? EMPTY;
  const vote = summary.mine;
  const mutation = useMutation({
    mutationFn: (next: ReactionSummary["mine"]) => save({ data: { slug, episode, device: device ?? "", vote: next } }),
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey });
      const before = qc.getQueryData<ReactionSummary>(queryKey) ?? EMPTY;
      qc.setQueryData(queryKey, applyVote(before, next));
      return { before };
    },
    onError: (_e, _next, ctx) => { if (ctx) qc.setQueryData(queryKey, ctx.before); },
    onSuccess: (fresh) => qc.setQueryData(queryKey, fresh),
  });
  const react = (value: "like" | "dislike") => { if (device && !mutation.isPending) mutation.mutate(toggleVote(vote, value)); };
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
      <Button variant="ghost" aria-label="Me gusta" aria-pressed={vote === "like"} onClick={() => react("like")}><ThumbsUp /><span>{formatCount(summary.likes)}</span></Button>
      <Button variant="ghost" aria-label="No me gusta" aria-pressed={vote === "dislike"} onClick={() => react("dislike")}><ThumbsDown /><span>{formatCount(summary.dislikes)}</span></Button>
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