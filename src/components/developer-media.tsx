import { useEffect, useRef, useState } from "react";

// Asset paths are served by Lovable; use the same public asset origin on external hosts.
export function mediaUrl(path: string) {
  return `https://animwxplax.lovable.app${path}`;
}

export function DeveloperMedia({ mp4, webm, poster, className, label }: { mp4: string; webm?: string; poster: string; className?: string; label?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    let inView = true;
    const play = () => {
      if (!inView || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion")) { video.pause(); return; }
      void video.play().catch(() => { /* poster remains visible when autoplay is blocked */ });
    };
    const observer = new IntersectionObserver(([entry]) => { inView = entry?.isIntersecting ?? false; play(); });
    observer.observe(video);
    video.addEventListener("canplay", play);
    document.addEventListener("visibilitychange", play);
    play();
    return () => { observer.disconnect(); video.removeEventListener("canplay", play); document.removeEventListener("visibilitychange", play); };
  }, []);
  if (failed) return <img className={className} src={mediaUrl(poster)} alt={label ?? ""} />;
  return <video ref={ref} className={className} poster={mediaUrl(poster)} autoPlay loop muted playsInline preload="metadata" aria-label={label} onError={() => setFailed(true)}>
    <source src={mediaUrl(mp4)} type="video/mp4" />
    {webm && <source src={mediaUrl(webm)} type="video/webm" />}
  </video>;
}

export function DeveloperTools() {
  return <div className="developer-tool-icons">
    <span role="img" aria-label="GitHub" title="GitHub"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.09c-3.14.68-3.8-1.33-3.8-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.03-.7.08-.69.08-.69 1.14.08 1.74 1.17 1.74 1.17 1.01 1.73 2.66 1.23 3.3.94.1-.73.4-1.23.72-1.51-2.51-.29-5.15-1.26-5.15-5.56 0-1.23.44-2.23 1.16-3.02-.12-.29-.5-1.43.11-2.99 0 0 .95-.3 3.09 1.15a10.8 10.8 0 0 1 5.62 0c2.14-1.45 3.09-1.15 3.09-1.15.61 1.56.23 2.7.11 2.99.72.79 1.16 1.79 1.16 3.02 0 4.31-2.65 5.27-5.17 5.55.41.35.77 1.03.77 2.08v3.09c0 .3.21.65.78.54A11.25 11.25 0 0 0 12 .75Z" /></svg></span>
    <span role="img" aria-label="Visual Studio Code" title="Visual Studio Code"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m17.3.9 5.9 2.85c.48.23.8.73.8 1.27v13.96c0 .54-.32 1.04-.8 1.27L17.3 23.1a1.42 1.42 0 0 1-1.61-.29L6.8 14.7 2.43 18.02a.94.94 0 0 1-1.13-.06L.31 17.1a.94.94 0 0 1-.01-1.43L4.1 12 .3 8.33a.94.94 0 0 1 .01-1.43l.99-.86a.94.94 0 0 1 1.13-.06L6.8 9.3 15.69 1.2A1.42 1.42 0 0 1 17.3.9ZM17 6.5 10.05 12 17 17.5Z" /></svg></span>
  </div>;
}