import type { SVGProps } from "react";

const b = (p: SVGProps<SVGSVGElement>) => ({
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...p,
});

export const IcAdd = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><rect x="3.5" y="3.5" width="17" height="17" rx="5.5" /><path d="M12 8.5v7M8.5 12h7" /></svg>
);
export const IcVideo = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}>
    <rect x="2.8" y="5" width="18.4" height="14" rx="3.6" />
    <path d="M2.8 9h18.4" opacity=".55" />
    <path d="m6.5 5 1.8 4M11 5l1.8 4M15.5 5l1.8 4" opacity=".55" />
    <path d="M10.4 12.3v3.9c0 .5.5.8.9.5l3-1.95c.4-.25.4-.8 0-1.05l-3-1.9c-.4-.3-.9 0-.9.5Z" fill="currentColor" stroke="none" />
  </svg>
);
export const IcRepo = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><path d="m12 3 8 4.3-8 4.3-8-4.3L12 3Z" /><path d="m4 12 8 4.3 8-4.3" /><path d="m4 16.5 8 4.3 8-4.3" /></svg>
);
export const IcSource = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><circle cx="12" cy="12" r="8.6" /><path d="M3.6 12h16.8M12 3.4c2.4 2.4 3.5 5.3 3.5 8.6S14.4 18.2 12 20.6M12 3.4C9.6 5.8 8.5 8.7 8.5 12s1.1 6.2 3.5 8.6" /></svg>
);
export const IcSeries = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}>
    <rect x="2.8" y="6.2" width="18.4" height="12.8" rx="3.2" />
    <path d="m8.5 2.8 3.5 3.4 3.5-3.4" />
    <path d="M6 21.2h12" opacity=".55" />
    <rect x="6" y="9.4" width="7.5" height="6.4" rx="1.6" opacity=".55" />
    <circle cx="17" cy="10.6" r=".9" fill="currentColor" stroke="none" />
    <path d="M16.2 14.6h1.6" />
  </svg>
);
export const IcLibrary = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><rect x="3.5" y="4" width="4.5" height="16" rx="1.4" /><rect x="9.8" y="4" width="4.5" height="16" rx="1.4" /><path d="m16.4 5.2 3.1-.8a1 1 0 0 1 1.2.7l3.3 12.7" transform="translate(-2.2 .6)" /></svg>
);
export const IcMenu = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><path d="M4 7h16M4 12h11M4 17h16" /></svg>
);
export const IcCheck = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)} strokeWidth={2.6}><path d="m6.5 12.4 3.6 3.5 7.4-7.8" /></svg>
);
