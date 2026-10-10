const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const ART = {
  developer: { text: "Built line by line with care.", svg: <g {...P}><rect x="6" y="10" width="52" height="36" rx="8" /><path d="m18 24-5 4 5 4M30 24l5 4-5 4M26 22l-3 12" /><path d="M24 54h16M32 46v8" /><circle cx="48" cy="20" r="2" fill="currentColor" stroke="none" /></g> },
  appearance: { text: "Make AniVell feel like yours.", svg: <g {...P}><circle cx="30" cy="32" r="20" /><circle cx="22" cy="26" r="3" /><circle cx="32" cy="20" r="3" /><circle cx="40" cy="28" r="3" /><path d="M30 52c-4 0-5-4-2-6s2-6-2-6" /><path d="m46 50 10-10" /></g> },
  viewing: { text: "Smooth playback, your way.", svg: <g {...P}><rect x="6" y="12" width="52" height="34" rx="9" /><path d="M27 22v14l12-7-12-7Z" /><path d="M14 54h36" /><circle cx="22" cy="54" r="3" fill="currentColor" stroke="none" /></g> },
  notifications: { text: "Never miss a new chapter.", svg: <g {...P}><path d="M18 42V28a14 14 0 0 1 28 0v14l4 5H14l4-5Z" /><path d="M27 52a5 5 0 0 0 10 0" /><path d="M50 14c3 2 5 6 5 10M14 14c-3 2-5 6-5 10" /></g> },
} as const;

export function SetArt({ k }: { k: keyof typeof ART }) {
  const a = ART[k];
  return (
    <div className="set-art" aria-hidden>
      <svg viewBox="0 0 64 64">{a.svg}</svg>
      <span>{a.text}</span>
    </div>
  );
}
