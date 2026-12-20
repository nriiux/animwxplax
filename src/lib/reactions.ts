export type Vote = "like" | "dislike" | null;
export type ReactionSummary = { likes: number; dislikes: number; mine: Vote };

/** Counts after one device changes its vote; a device never holds more than one vote per episode. */
export function applyVote(s: ReactionSummary, next: Vote): ReactionSummary {
  const likes = s.likes - (s.mine === "like" ? 1 : 0) + (next === "like" ? 1 : 0);
  const dislikes = s.dislikes - (s.mine === "dislike" ? 1 : 0) + (next === "dislike" ? 1 : 0);
  return { likes: Math.max(0, likes), dislikes: Math.max(0, dislikes), mine: next };
}

/** Tapping the vote already held removes it; tapping the other one switches. */
export function toggleVote(current: Vote, tapped: "like" | "dislike"): Vote {
  return current === tapped ? null : tapped;
}

export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  const [value, unit] = n < 1_000_000 ? [n / 1000, "K"] : [n / 1_000_000, "M"];
  return `${(Math.floor(value * 10) / 10).toFixed(1).replace(/\.0$/, "")}${unit}`;
}
