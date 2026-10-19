/** App-wide icon set drawn in the same bold, rounded, open-stroke style as the bottom bar. */
import type { ReactNode, SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string };
const mk = (d: ReactNode) => {
  const C = ({ size, strokeWidth = 2.3, ...p }: P) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      {...(size ? { width: size, height: size } : {})} {...p}>{d}</svg>
  );
  return C;
};

export const House = mk(<path d="M4 10.5 12 4l8 6.5V18a2 2 0 0 1-2 2h-3.5v-5.5h-5V20H6a2 2 0 0 1-2-2v-4" />);
export const Search = mk(<><path d="M18 11a7 7 0 1 0-2.05 4.95L20 20" /><path d="M8 11a3 3 0 0 1 3-3" /></>);
export const ChevronLeft = mk(<path d="M14.5 5.5 8 12l6.5 6.5" />);
export const ChevronRight = mk(<path d="M9.5 5.5 16 12l-6.5 6.5" />);
export const ArrowRight = mk(<><path d="M4.5 12H19" /><path d="m13.5 6 6 6-6 6" /></>);
export const X = mk(<path d="M6.5 6.5 17.5 17.5M17.5 6.5l-4 4M10 14l-3.5 3.5" />);
export const Check = mk(<path d="m5.5 12.5 4.2 4L18.5 7.5" />);
export const Plus = mk(<path d="M12 5v14M5 12h5M14 12h5" />);
export const Play = mk(<path d="M7 6.2v11.6c0 1 1.1 1.6 1.9 1.1l9-5.8c.8-.5.8-1.7 0-2.2l-9-5.8C8.1 4.6 7 5.2 7 6.2Z" />);
export const Pause = mk(<><path d="M8 5.5v13" /><path d="M16 5.5v13" /></>);
export const Heart = mk(<path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 3-2.2 5.6-4.3 7.4" />);
export const Film = mk(<><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3M10.5 10v4l3.5-2-3.5-2Z" /></>);
export const Clapperboard = mk(<><path d="M4 10h16v7.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5V10" /><path d="m4 10-.6-2.6a1.6 1.6 0 0 1 1.2-2l11-2.5a1.6 1.6 0 0 1 2 1.2l.4 1.9M9 5.6l2 3.5M13.5 4.5l2 3.5" /></>);
export const LayoutGrid = mk(<><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><path d="M13.5 16.7V18a2 2 0 0 0 2 2H18a2 2 0 0 0 2-2v-2.5a2 2 0 0 0-2-2h-2.5" /></>);
export const List = mk(<path d="M9 6.5h11M9 12h11M9 17.5h7M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />);
export const Info = mk(<><path d="M20.5 12A8.5 8.5 0 1 1 15 4.1" /><path d="M12 11v5.5M12 7.8h.01" /></>);
export const AlertCircle = mk(<><path d="M20.5 12A8.5 8.5 0 1 1 15 4.1" /><path d="M12 7.5v5M12 16h.01" /></>);
export const Captions = mk(<><path d="M20 12v4a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h10a3 3 0 0 1 2.6 1.5" /><path d="M10.5 10.5a2 2 0 1 0 0 3M16.5 10.5a2 2 0 1 0 0 3" /></>);
export const MessageSquareText = mk(<><path d="M20 12.5V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h1.5v3l4-3H17" /><path d="M8.5 9h7M8.5 12.5h4" /></>);
export const Mic = mk(<><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 11.2 4.5M12 17.5V20.5" /></>);
export const Headphones = mk(<><path d="M4 16v-4a8 8 0 0 1 14.5-4.6" /><path d="M20 12v4" /><rect x="4" y="13.5" width="4" height="6.5" rx="2" /><rect x="16" y="13.5" width="4" height="6.5" rx="2" /></>);
export const Monitor = mk(<><path d="M20.5 11V7a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 7v7A2.5 2.5 0 0 0 6 16.5h12" /><path d="M9 20h6M12 16.5V20" /></>);
export const Gauge = mk(<><path d="M4.2 16a8.5 8.5 0 1 1 15.6 0" /><path d="m12 13 3.5-4" /><path d="M7 16h.01" /></>);
export const RotateCcw = mk(<><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4.5v4h4" /></>);
export const RotateCw = mk(<><path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4.5v4h-4" /></>);
export const RefreshCw = mk(<><path d="M19.5 9.5A8 8 0 0 0 5 7.5M4.5 14.5A8 8 0 0 0 19 16.5" /><path d="M19.5 4.5v5h-5M4.5 19.5v-5h5" /></>);
export const Loader2 = mk(<path d="M20 12a8 8 0 1 1-5.5-7.6" />);
export const PictureInPicture2 = mk(<><path d="M20.5 11V7A2.5 2.5 0 0 0 18 4.5H6A2.5 2.5 0 0 0 3.5 7v10A2.5 2.5 0 0 0 6 19.5h4" /><rect x="13.5" y="13.5" width="7" height="6" rx="1.8" /></>);
export const Maximize = mk(<path d="M4 9V6.5A2.5 2.5 0 0 1 6.5 4H9M15 4h2.5A2.5 2.5 0 0 1 20 6.5V9M20 15v2.5a2.5 2.5 0 0 1-2.5 2.5H15M9 20H6.5A2.5 2.5 0 0 1 4 17.5V15" />);
export const Lock = mk(<><path d="M19 13.5V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h10" /><path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14.5v2" /></>);
export const LockOpen = mk(<><path d="M19 13.5V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h10" /><path d="M8 10V7.5a4 4 0 0 1 7.6-1.7M12 14.5v2" /></>);
export const Bell = mk(<><path d="M18 13.5V10a6 6 0 0 0-12 0v3.5L4.5 17h15" /><path d="M10 20h4" /></>);
export const Instagram = mk(<><path d="M20 12v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4h8a4 4 0 0 1 3 1.4" /><circle cx="12" cy="12" r="3.5" /><path d="M16.8 7.2h.01" /></>);
export const Code = mk(<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.5 5l-3 14" />);
export const Terminal = mk(<><path d="M20.5 12v5A2.5 2.5 0 0 1 18 19.5H6A2.5 2.5 0 0 1 3.5 17V7A2.5 2.5 0 0 1 6 4.5h12" /><path d="m7.5 9.5 2.5 2.5-2.5 2.5M12.5 15h4" /></>);
export const Cpu = mk(<><rect x="6" y="6" width="12" height="12" rx="3" /><path d="M10 10h4v4M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3" /></>);
export const Layers = mk(<><path d="m12 4 8 4.3-8 4.3-8-4.3L12 4Z" /><path d="m4 12.5 8 4.3 8-4.3M4 16.5l8 4 4-2" /></>);
export const Rocket = mk(<><path d="M9.5 14.5 7 12c1.5-4.5 5-8 11-8.5-.5 6-4 9.5-8.5 11Z" /><path d="M7 12H4.5l2-3h3M12 17v2.5l3-2v-3M6.5 17.5 4.5 19.5" /></>);
export const User = mk(<><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 12.8-5.3" /></>);
export const BadgeCheck = mk(<><path d="M20 12a8 8 0 1 1-3.5-6.6" /><path d="m8.5 12 2.5 2.5 6.5-7" /></>);
export const CalendarDays = mk(<><path d="M20 12V7.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 7.5v10A2.5 2.5 0 0 0 6.5 20H14" /><path d="M8 3v4M16 3v4M4 10h16M8 14h.01M12 14h.01M8 17h.01" /></>);
export const Brush = mk(<><path d="m14 4 6 6-7 7-6-6" /><path d="M7 11c-2 0-3 1.5-3 3.5 0 2-1 3-1.5 3.5H8a4 4 0 0 0 4-4" /></>);
export const Globe = mk(<><path d="M20.5 12A8.5 8.5 0 1 1 12 3.5" /><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5" /></>);
export const Languages = mk(<><path d="M4 6h8M8 4v2M10.5 6c-.6 3.5-2.8 6-6 7.5M6 9c1 2 2.5 3.5 4.5 4.5" /><path d="m12.5 20 3.5-8 3.5 8M13.8 17h4.4" /></>);
export const MapPin = mk(<><path d="M19 10.5c0 4.5-7 10-7 10s-7-5.5-7-10a7 7 0 0 1 12-4.9" /><circle cx="12" cy="10.5" r="2.5" /></>);
export const Smartphone = mk(<><path d="M17.5 12v6a2.5 2.5 0 0 1-2.5 2.5H9A2.5 2.5 0 0 1 6.5 18V6A2.5 2.5 0 0 1 9 3.5h6A2.5 2.5 0 0 1 17.5 6" /><path d="M11 17.5h2" /></>);
export const Moon = mk(<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />);
export const Zap = mk(<path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12l1-7Z" />);
export const Shield = mk(<><path d="M19 12V6.5L12 4 5 6.5V12c0 4.5 3 7 7 8.5 1.8-.7 3.3-1.6 4.5-2.8" /><path d="m9 12 2 2 4-4" /></>);
export const BatteryLow = mk(<><path d="M17.5 7H6a2.5 2.5 0 0 0-2.5 2.5v5A2.5 2.5 0 0 0 6 17h11.5a2.5 2.5 0 0 0 2.5-2.5V12" /><path d="M7 10.5v3M21.5 10.5v3" /></>);
export const Thermometer = mk(<><path d="M14.5 13.5V5.5a2.5 2.5 0 0 0-5 0v8a4.5 4.5 0 1 0 6.8 1.6" /><path d="M12 9v7" /></>);
export const Activity = mk(<path d="M3.5 12h3.5l2.5-6 5 12 2.5-6h3.5" />);
export const Wind = mk(<path d="M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5M3.5 13h15a2.5 2.5 0 1 1-2.5 2.5M3.5 17h6" />);
export const Mail = mk(<><path d="M20.5 12V7.5A2.5 2.5 0 0 0 18 5H6a2.5 2.5 0 0 0-2.5 2.5v9A2.5 2.5 0 0 0 6 19h12" /><path d="m4 7.5 8 5.5 6-4" /></>);
export const KeyRound = mk(<><circle cx="8" cy="15" r="4" /><path d="M11 12 19.5 3.5M16 7l2.5 2.5M14 9l1.5 1.5" /></>);
export const LogOut = mk(<><path d="M10 20H7a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 7 4h3" /><path d="M10 12h10M16 8l4 4-4 4" /></>);
export const History = mk(<><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4.5v4h4M12 8v4.5l3 2" /></>);
export const Clock = mk(<><path d="M20 12a8 8 0 1 1-4-6.9" /><path d="M12 7.5V12l3 2" /></>);
export const ExternalLink = mk(<><path d="M19 13.5V17a2.5 2.5 0 0 1-2.5 2.5h-9.5A2.5 2.5 0 0 1 4.5 17V7.5A2.5 2.5 0 0 1 7 5h3.5" /><path d="M14 4h6v6M20 4l-8 8" /></>);
export const Trash2 = mk(<><path d="M4 7h16M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2" /><path d="M6 7l.8 11.2A2 2 0 0 0 8.8 20h6.4a2 2 0 0 0 2-1.8L17.6 12M10 11v5M14 11v5" /></>);
/** Replaces the old star/sparkle mark: an open book for story & personality. */
export const Sparkles = mk(<><path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V9" /><path d="M12 6.5v13M20 5.5V5c-2.5-.4-4.8 0-6.5 1" /></>);
