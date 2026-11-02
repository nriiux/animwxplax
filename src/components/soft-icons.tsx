import type { SVGProps } from "react";
// Bold, rounded monoline icons with open strokes (reference style).
const base = (p: SVGProps<SVGSVGElement>) => ({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p });
export const SoftHome = (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M4 10.5 12 4l8 6.5V18a2 2 0 0 1-2 2h-3.5v-5.5h-5V20H6a2 2 0 0 1-2-2v-4" /></svg>);
export const SoftSearch = (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M18 11a7 7 0 1 0-2.05 4.95L20 20" /><path d="M8 11a3 3 0 0 1 3-3" /></svg>);
export const SoftCollection = (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M5 20V5.5A1.5 1.5 0 0 1 6.5 4h11A1.5 1.5 0 0 1 19 5.5V17" /><path d="M5 20h11.5" /><path d="M9 9h6M9 13h3" /></svg>);
export const SoftSettings = (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M8 4h8l4 8-4 8H8l-4-8 2-4" /><circle cx="12" cy="12" r="2.6" /></svg>);
export const SoftAiring = (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /><path d="m10.5 13.2 3.6 2.1-3.6 2.1z" /></svg>);
