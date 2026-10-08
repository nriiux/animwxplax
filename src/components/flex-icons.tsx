/** Rounded, chunky line icons in the style of Streamline Flex. */
import type { SVGProps } from "react";

const base = (p: SVGProps<SVGSVGElement>) => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...p,
});

export const FlexShare = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M12 3.5v10.5" />
    <path d="M8.2 7.1 12 3.4l3.8 3.7" />
    <path d="M8.5 10.2H7.3c-1.6 0-2.6 1-2.7 2.6-.2 2.2-.2 4.4 0 6.5.1 1.5 1.1 2.4 2.6 2.5 3.2.2 6.4.2 9.6 0 1.5-.1 2.5-1 2.6-2.5.2-2.1.2-4.3 0-6.5-.1-1.6-1.1-2.6-2.7-2.6h-1.2" />
  </svg>
);

export const FlexAddSquare = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M3.6 8.2c.2-2.5 2-4.4 4.6-4.6 2.5-.2 5.1-.2 7.6 0 2.6.2 4.4 2.1 4.6 4.6.2 2.5.2 5.1 0 7.6-.2 2.6-2 4.4-4.6 4.6-2.5.2-5.1.2-7.6 0-2.6-.2-4.4-2-4.6-4.6-.2-2.5-.2-5.1 0-7.6Z" />
    <path d="M12 8.3v7.4M8.3 12h7.4" />
  </svg>
);

export const FlexCheck = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M12 21c5 0 9-4 9-9s-4-9-9-9-9 4-9 9 4 9 9 9Z" />
    <path d="m8 12.4 2.7 2.7L16.2 9.4" />
  </svg>
);

export const FlexBell = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M5.6 10.4c0-3.6 2.8-6.8 6.4-6.8s6.4 3.2 6.4 6.8v3.3c0 .9.4 1.7 1 2.3.9.8.4 2.2-.8 2.3-4.4.4-8.8.4-13.2 0-1.2-.1-1.7-1.5-.8-2.3.6-.6 1-1.4 1-2.3v-3.3Z" />
    <path d="M9.6 20.6c.6.6 1.4 1 2.4 1s1.8-.4 2.4-1" />
  </svg>
);

export const FlexHome = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M3.4 10.6 12 3.6l8.6 7" />
    <path d="M5.4 9.2v8.6c0 1.5 1 2.6 2.5 2.7 2.7.2 5.5.2 8.2 0 1.5-.1 2.5-1.2 2.5-2.7V9.2" />
    <path d="M10 20.4v-4.2c0-1.1.9-2 2-2s2 .9 2 2v4.2" fill="currentColor" />
  </svg>
);

export const FlexClose = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
  </svg>
);

/** Official Google Chrome logo colors and geometry. */
export const ChromeLogo = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 48 48" aria-hidden="true" {...p}>
    <path fill="#DB4437" d="M24 4a20 20 0 0 1 17.32 10H24a10 10 0 0 0-9.16 6L8.7 9.45A19.95 19.95 0 0 1 24 4Z" />
    <path fill="#0F9D58" d="M8.7 9.45 17.34 24.4A10 10 0 0 0 26.6 33.66l-6.17 10.02A20 20 0 0 1 8.7 9.45Z" />
    <path fill="#FFCD40" d="M41.32 14A20 20 0 0 1 20.43 43.68l8.65-14.98A10 10 0 0 0 30.9 17.1 9.96 9.96 0 0 0 24 14h17.32Z" />
    <circle cx="24" cy="24" r="9.2" fill="#fff" />
    <circle cx="24" cy="24" r="7.4" fill="#4285F4" />
  </svg>
);

/** Four-point spark with a small companion star. */
export const FlexStar = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path fill="currentColor" d="M10 3.2c.3 0 .5.2.6.5l.9 3.1c.4 1.4 1.5 2.5 2.9 2.9l3.1.9c.6.2.6 1 0 1.2l-3.1.9c-1.4.4-2.5 1.5-2.9 2.9l-.9 3.1c-.2.6-1 .6-1.2 0l-.9-3.1c-.4-1.4-1.5-2.5-2.9-2.9l-3.1-.9c-.6-.2-.6-1 0-1.2l3.1-.9c1.4-.4 2.5-1.5 2.9-2.9l.9-3.1c.1-.3.3-.5.6-.5Z" />
    <path fill="currentColor" opacity=".7" d="M18.5 14.6c.2 0 .3.1.4.3l.3 1c.2.6.6 1 1.2 1.2l1 .3c.4.1.4.6 0 .7l-1 .3c-.6.2-1 .6-1.2 1.2l-.3 1c-.1.4-.6.4-.7 0l-.3-1c-.2-.6-.6-1-1.2-1.2l-1-.3c-.4-.1-.4-.6 0-.7l1-.3c.6-.2 1-.6 1.2-1.2l.3-1c.1-.2.2-.3.3-.3Z" />
  </svg>
);

/** Stacked screens with a play mark: a list of episodes. */
export const FlexEpisodes = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ strokeWidth: 1.9, ...p })}>
    <path d="M7 3.6h10" opacity=".55" />
    <path d="M3.4 9.6c.1-2 1.5-3.4 3.5-3.5 3.4-.2 6.8-.2 10.2 0 2 .1 3.4 1.5 3.5 3.5.2 2.6.2 5.2 0 7.8-.1 2-1.5 3.4-3.5 3.5-3.4.2-6.8.2-10.2 0-2-.1-3.4-1.5-3.5-3.5-.2-2.6-.2-5.2 0-7.8Z" />
    <path d="M10.4 10.6c0-.6.6-.9 1.1-.6l3 1.9c.5.3.5.9 0 1.2l-3 1.9c-.5.3-1.1 0-1.1-.6v-3.8Z" fill="currentColor" />
  </svg>
);

/** Bookmark with a check: saved to my list. */
export const FlexSaved = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ strokeWidth: 2, ...p })}>
    <path d="M5.6 6.4c.1-1.6 1.3-2.8 2.9-2.9 2.3-.1 4.7-.1 7 0 1.6.1 2.8 1.3 2.9 2.9.2 4.3.2 8.6 0 12.9-.1.9-1.1 1.4-1.8.9l-3.7-2.6c-.6-.4-1.3-.4-1.8 0l-3.7 2.6c-.7.5-1.7 0-1.8-.9-.2-4.3-.2-8.6 0-12.9Z" />
    <path d="m9.2 10.4 1.9 1.9 3.7-3.7" />
  </svg>
);
