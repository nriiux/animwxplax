import { useCallback, useEffect, useRef, useState, type ReactNode, type CSSProperties, type SVGProps, type MouseEvent as RME, type PointerEvent as RPE } from "react";
import { Button } from "@/components/ui/button";
import { setPref, usePrefs } from "@/lib/prefs";
import { createScrubPreviewSync, controlsHideDelay, fullscreenAction, scrubTarget, setPlaybackSpeed, transitionPlaybackSpeed, shouldAutoHideControls } from "@/lib/player-controls";
import { SUB_FONTS, type ZenServer, type ZenSource } from "@/components/zen-player";
import { BUFFER_TIMEOUT_MS, isAutoplayBlocked, playbackFailure, startupWatch } from "@/lib/playback-recovery";

const PLAYER_CSS = `
.vp-root{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.vp-root .vp-stage{background:var(--player-background)}
.vp-root .vp-video{object-position:center}
.vp-root .vp-rotate-hint{position:absolute;z-index:60;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:80px;height:80px;pointer-events:none;color:var(--color-foreground)}
.vp-root .vp-rotate-phone{animation:vp-phone-turn 2.8s cubic-bezier(.22,.61,.36,1) infinite;transform-origin:center;will-change:transform}
@keyframes vp-phone-turn{0%,12%{transform:translateY(3px) rotate(0);opacity:.65}48%,72%{transform:translateY(-3px) rotate(-90deg);opacity:1}100%{transform:translateY(3px) rotate(0);opacity:.65}}
.vp-root .vp-play-toggle,.vp-root .vp-play-toggle:hover,.vp-root .vp-play-toggle:active{background:transparent;transform:none;transition:none}
.vp-root .vp-hold-badge{opacity:0;transform:translateZ(0);transition:opacity .15s linear}.vp-root .vp-hold-badge[data-on]{opacity:1}
.vp-root .vp-stage:has(.vp-hold-badge[data-on]) .vp-controls-top{opacity:0;pointer-events:none}
.vp-root .vp-actions{display:flex;align-items:center;justify-content:space-between;gap:.25rem;min-width:0}
.vp-root .vp-landscape-action{display:none}
.vp-root .vp-chapters{display:grid;grid-template-columns:1fr;gap:.5rem}
.vp-root .vp-chapter{min-height:48px;background:var(--color-secondary);color:var(--color-secondary-foreground);border:1px solid var(--color-border);border-radius:8px;font-variant-numeric:tabular-nums}
.vp-root .vp-chapter[aria-current="true"]{background:var(--color-primary);color:var(--color-primary-foreground);border-color:var(--color-primary)}
@media(orientation:landscape){.vp-root .vp-landscape-action{display:flex}.vp-root .vp-actions{justify-content:center;gap:1.4rem}.vp-root .vp-actions button{min-height:44px;flex-shrink:0}.vp-root .vp-actions button span{display:inline}.vp-root .vp-panel{width:min(420px,55vw);border-radius:8px;padding:1rem}.vp-root .vp-row{min-height:56px;padding:.5rem .7rem}.vp-root .vp-icon-tile{width:2.2rem;height:2.2rem;border-radius:8px}.vp-root .vp-option{min-height:52px;border-radius:8px}.vp-root .vp-speed-option{min-height:48px;border-radius:8px}.vp-root .vp-section-label{margin-top:.8rem;letter-spacing:0}.vp-root .vp-panel .anim-rise{animation:none}.vp-root .vp-quick-card{padding:.55rem .7rem}.vp-root .vp-quick-card+.vp-quick-card{margin-top:.4rem}.vp-root .vp-quick-card .range{margin-top:0}.vp-root .vp-quick-card .vp-icon-tile{width:30px;height:30px}}
@media(orientation:landscape) and (max-width:740px){.vp-root .vp-actions button{gap:.3rem;padding-inline:.25rem;font-size:.75rem}.vp-root .vp-actions button svg{width:20px;height:20px}.vp-root .vp-actions .vp-secondary-action span{display:none}}
.vp-root .vp-controls-top{padding:.5rem .75rem 0;gap:.25rem}
.vp-root .vp-fullscreen .vp-controls-top{padding-top:calc(env(safe-area-inset-top,0px) + .5rem);padding-right:max(.75rem,env(safe-area-inset-right,0px));padding-left:max(.75rem,env(safe-area-inset-left,0px))}
.vp-root .vp-controls-bottom{padding-right:max(.75rem,env(safe-area-inset-right,0px));padding-bottom:max(.5rem,env(safe-area-inset-bottom,0px));padding-left:max(.75rem,env(safe-area-inset-left,0px))}
.vp-root .vp-panel{padding-bottom:max(1.25rem,env(safe-area-inset-bottom,0px));overscroll-behavior:contain;scrollbar-width:none;border:1px solid color-mix(in oklab,var(--color-foreground) 10%,transparent);box-shadow:0 24px 80px color-mix(in oklab,var(--color-background) 45%,transparent)}
.vp-root .vp-panel::-webkit-scrollbar{display:none}
.vp-root .vp-sheet-handle{width:38px;height:4px;margin:-.35rem auto .7rem;border-radius:99px;background:color-mix(in oklab,var(--color-foreground) 25%,transparent)}
.vp-root .vp-panel-header{position:sticky;top:-1rem;z-index:3;margin:-.25rem -.25rem .75rem;padding:.25rem .25rem .75rem;background:linear-gradient(to bottom,var(--color-popover) 78%,transparent);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.vp-root .vp-section-label{margin:1.15rem .35rem .45rem;font-size:.7rem;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:color-mix(in oklab,var(--color-foreground) 48%,transparent)}
.vp-root .vp-settings-group{border:0;border-radius:0;background:transparent}
.vp-root .vp-icon-tile{display:grid;place-items:center;flex:0 0 auto;width:2.5rem;height:2.5rem;border-radius:10px;border:1px solid color-mix(in oklab,var(--color-foreground) 10%,transparent);background:color-mix(in oklab,var(--color-foreground) 7%,transparent);color:var(--color-foreground)}
.vp-root .vp-row{min-height:4.25rem;padding:.65rem .8rem;border-radius:0;transition:background-color .2s,transform .18s}
.vp-root .vp-row+.vp-row{border-top:1px solid color-mix(in oklab,var(--color-foreground) 6.5%,transparent)}
.vp-root .vp-row:hover{background:color-mix(in oklab,var(--color-foreground) 6.5%,transparent)}
.vp-root .vp-option{min-height:3.65rem;padding:.7rem .85rem;border:1px solid transparent;border-radius:1rem;transition:background-color .2s,border-color .2s,transform .18s}
.vp-root .vp-option.is-active{border-color:color-mix(in oklab,var(--color-foreground) 12%,transparent);background:color-mix(in oklab,var(--color-foreground) 9%,transparent)}
.vp-root .vp-option-check{display:grid;place-items:center;flex:0 0 auto;width:1.45rem;height:1.45rem;margin-left:.75rem;border:1.5px solid color-mix(in oklab,var(--color-foreground) 22%,transparent);border-radius:99px;color:var(--color-background)}
.vp-root .vp-option.is-active .vp-option-check{border-color:var(--color-foreground);background:var(--color-foreground)}
.vp-root .vp-quick-card{padding:.85rem;border:1px solid color-mix(in oklab,var(--color-foreground) 7.5%,transparent);border-radius:1.15rem;background:color-mix(in oklab,var(--color-foreground) 3.5%,transparent)}
.vp-root .vp-quick-card+.vp-quick-card{margin-top:.55rem}
.vp-root .vp-value-pill{min-width:3.25rem;padding:.3rem .55rem;border-radius:99px;background:color-mix(in oklab,var(--color-foreground) 7%,transparent);font-size:.75rem;font-weight:650;text-align:center;font-variant-numeric:tabular-nums;color:color-mix(in oklab,var(--color-foreground) 82%,transparent)}
.vp-root .vp-switch-row{display:flex;align-items:center;width:100%;min-height:4.35rem;gap:.75rem;padding:.65rem .8rem;text-align:left;color:var(--color-foreground)}
.vp-root .vp-switch-row+.vp-switch-row{border-top:0}
.vp-root .vp-switch{position:relative;flex:0 0 auto;width:2.85rem;height:1.7rem;border-radius:99px;background:color-mix(in oklab,var(--color-foreground) 16%,transparent);transition:background-color .22s}
.vp-root .vp-switch::after{content:'';position:absolute;top:.18rem;left:.18rem;width:1.34rem;height:1.34rem;border-radius:99px;background:var(--color-foreground);box-shadow:0 2px 5px color-mix(in oklab,var(--color-background) 30%,transparent);transition:transform .24s cubic-bezier(.2,.9,.3,1)}
.vp-root .vp-switch[data-on="true"]{background:var(--color-foreground)}
.vp-root .vp-switch[data-on="true"]::after{background:var(--color-background);transform:translateX(1.15rem)}
.vp-root .vp-speed-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.55rem}
.vp-root .vp-speed-option{display:flex;min-height:3.6rem;align-items:center;justify-content:center;border:1px solid color-mix(in oklab,var(--color-foreground) 7.5%,transparent);border-radius:1rem;background:color-mix(in oklab,var(--color-foreground) 4.5%,transparent);font-size:.95rem;font-weight:650;color:var(--color-foreground)}
.vp-root .vp-speed-option.is-active{border-color:var(--color-foreground);background:var(--color-foreground);color:var(--color-background)}
.vp-root .vp-choice{min-height:2.75rem;padding:.65rem 1rem;border:1px solid transparent}
.vp-root .vp-choice.is-active{box-shadow:0 2px 10px color-mix(in oklab,var(--color-background) 18%,transparent)}
.vp-root .press{transition:transform .18s cubic-bezier(.3,.7,.4,1),background-color .2s,opacity .2s,box-shadow .25s}.vp-root .press:active{transform:scale(.96)}
@media (orientation:landscape) and (max-height:520px){.vp-root .vp-panel{top:max(.5rem,env(safe-area-inset-top,0px));right:max(.5rem,env(safe-area-inset-right,0px));bottom:max(.5rem,env(safe-area-inset-bottom,0px));left:auto;width:min(390px,52vw);max-height:none;border-radius:1.5rem}.vp-root .vp-sheet-handle{display:none}.vp-root .vp-panel-header{top:-1rem}}
@media (min-width:768px){.vp-root .vp-sheet-handle{display:none}}
@keyframes vp-sheet-up{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes vp-sheet-down{from{transform:translateY(0)}to{transform:translateY(100%)}}
@keyframes vp-sheet-left{from{transform:translateX(100%);opacity:.4}to{transform:translateX(0);opacity:1}}
@keyframes vp-sheet-right{from{transform:translateX(0);opacity:1}to{transform:translateX(100%);opacity:0}}
@keyframes vp-fade{from{opacity:0}to{opacity:1}}
@keyframes vp-fade-out{from{opacity:1}to{opacity:0}}
@keyframes vp-pop{0%{transform:scale(.6);opacity:0}40%{opacity:.9}100%{transform:scale(1.25);opacity:0}}
@keyframes vp-center{0%{transform:scale(.82);opacity:0;filter:blur(4px)}22%{transform:scale(1);opacity:1;filter:blur(0)}70%{transform:scale(1.02);opacity:1}100%{transform:scale(1.14);opacity:0}}
@keyframes vp-ring{0%{transform:scale(.9);opacity:.55}100%{transform:scale(1.7);opacity:0}}
@keyframes vp-push-in{from{transform:translateX(26%);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes vp-push-back{from{transform:translateX(-26%);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes vp-rise{from{transform:translateY(12px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes vp-swap{0%{transform:scale(.6) rotate(-90deg);opacity:0;filter:blur(3px)}60%{transform:scale(1.06) rotate(4deg);opacity:1;filter:blur(0)}100%{transform:scale(1) rotate(0)}}
@keyframes vp-check{0%{transform:scale(0) rotate(-25deg);opacity:0}70%{transform:scale(1.3);opacity:1}100%{transform:scale(1)}}
@keyframes vp-spin{to{transform:rotate(360deg)}}
@keyframes vp-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-3px)}45%{transform:translateX(3px)}70%{transform:translateX(-2px)}}
@keyframes vp-glow{0%{box-shadow:0 0 0 0 color-mix(in oklab,var(--color-foreground) 35%,transparent)}100%{box-shadow:0 0 0 14px color-mix(in oklab,var(--color-foreground) 0%,transparent)}}
@keyframes vp-loader{to{transform:rotate(360deg)}}
.vp-root .anim-sheet{animation:vp-sheet-up .4s cubic-bezier(.2,.9,.3,1)}
.vp-root .anim-sheet-out{animation:vp-sheet-down .26s cubic-bezier(.5,0,.75,0) forwards}
.vp-root .anim-fade{animation:vp-fade .3s ease-out}
.vp-root .anim-fade-out{animation:vp-fade-out .24s ease-in forwards}
.vp-root .anim-pop{animation:vp-pop .6s ease-out forwards}
.vp-root .anim-center{animation:vp-center .62s cubic-bezier(.16,1,.3,1) forwards;position:relative;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 0 0 1px color-mix(in oklab,var(--color-foreground) 14%,transparent) inset}
.vp-root .anim-center::after{content:'';position:absolute;inset:0;border-radius:inherit;border:1.5px solid color-mix(in oklab,var(--color-foreground) 50%,transparent);animation:vp-ring .62s cubic-bezier(.16,1,.3,1) forwards}
.vp-root .anim-push{animation:vp-push-in .32s cubic-bezier(.2,.9,.3,1) backwards}
.vp-root .anim-push-back{animation:vp-push-back .32s cubic-bezier(.2,.9,.3,1) backwards}
.vp-root .anim-rise{animation:vp-rise .34s cubic-bezier(.2,.9,.3,1) backwards;animation-delay:calc(var(--i,0)*var(--d,45ms))}
.vp-root .anim-swap{animation:vp-swap .42s cubic-bezier(.16,1,.3,1)}
.vp-root .anim-check{animation:vp-check .36s cubic-bezier(.2,.9,.3,1) backwards}
.vp-root .anim-spin{animation:vp-spin .75s cubic-bezier(.4,0,.2,1)}
.vp-root .anim-shake{animation:vp-shake .4s ease-in-out}
.vp-root .anim-glow{animation:vp-glow .65s ease-out}
.vp-root .vp-loader{width:38px;height:38px;border:3.5px solid var(--player-accent-dim);border-top-color:var(--player-accent);border-right-color:var(--player-accent);border-bottom-color:var(--player-accent);border-radius:50%;animation:vp-loader .85s linear infinite}
.vp-root .vp-stage:not(.vp-fullscreen) .vp-panel{position:fixed;inset:auto 0 0;margin-inline:auto;width:min(100%,480px);max-height:80dvh;z-index:10002}
.vp-root .vp-stage:not(.vp-fullscreen) .vp-panel-backdrop{position:fixed;z-index:10001}
/* Independent stage overlay: catalog video rules must not stretch the thumbnail. */
.vp-root .vp-scrub-preview{position:absolute;z-index:30;bottom:78px;left:clamp(20%,var(--p,50%),80%);width:min(144px,32%);transform:translateX(-50%);display:none;flex-direction:column;align-items:center;gap:4px;pointer-events:none}
.vp-root .vp-scrub-preview[data-on]{display:flex}
.vp-root .vp-scrub-preview video{position:static;inset:auto;display:block;width:100%;height:auto;min-height:0;aspect-ratio:16/9;object-fit:contain;background:var(--player-background);border:1px solid color-mix(in oklab,var(--color-foreground) 80%,transparent);border-radius:4px;box-shadow:0 4px 12px color-mix(in oklab,var(--color-background) 30%,transparent);visibility:hidden}
.vp-root .vp-scrub-preview[data-frame] video{visibility:visible}
.vp-root .vp-scrub-preview span{color:var(--color-foreground);text-shadow:0 1px 4px var(--player-background);font-size:.75rem;font-weight:650;font-variant-numeric:tabular-nums}
.vp-root .vp-fullscreen .vp-scrub-preview{bottom:clamp(78px,22%,120px);width:min(224px,32%,calc((100dvh - 160px) * 16 / 9))}
.vp-root .vp-feedback{display:flex;align-items:center;gap:.55rem;padding:.4rem .75rem;border:1px solid color-mix(in oklab,var(--color-foreground) 24%,transparent);border-radius:99px;background:color-mix(in oklab,var(--color-foreground) 10%,transparent);color:var(--color-foreground);text-shadow:0 1px 4px var(--player-background);font-size:.8125rem;font-weight:650;font-variant-numeric:tabular-nums}
.vp-root .vp-feedback-meter{width:54px;height:3px;border-radius:99px;background:color-mix(in oklab,var(--color-foreground) 25%,transparent);overflow:hidden}
.vp-root .vp-feedback-meter i{display:block;height:100%;background:var(--color-foreground);border-radius:inherit}
.vp-root .vp-timeline{display:flex;justify-content:space-between;margin-bottom:2px;font-size:.75rem;font-variant-numeric:tabular-nums}
.vp-root .vp-controls-bottom{padding:0 .75rem .15rem}
.vp-root .range.thin::-webkit-slider-runnable-track{height:4px;background:linear-gradient(to right,var(--player-accent) var(--p,0%),var(--player-track) var(--p,0%))}
.vp-root .range.thin::-webkit-slider-thumb{background:var(--player-accent);box-shadow:var(--player-thumb-shadow);width:13px;height:13px;margin-top:-4.5px}
.vp-root .range.thin::-moz-range-progress,.vp-root .range.thin::-moz-range-thumb{background:var(--player-accent)}
.vp-root .vp-controls-top{justify-content:flex-end;gap:.35rem}
.vp-root .vp-back{margin-right:auto}
.vp-root .vp-now{display:none;min-width:0;flex:1;flex-direction:column;margin-right:auto;padding-left:.25rem;text-align:left}
.vp-root .vp-now strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:1rem;font-weight:800;text-transform:uppercase;letter-spacing:.01em}
.vp-root .vp-now span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.8125rem;color:var(--color-muted-foreground)}
@media(orientation:landscape){.vp-root .vp-now{display:flex}.vp-root .vp-controls-top:has(.vp-now) .vp-back{margin-right:0}}
@media(min-width:768px){
.vp-root .anim-sheet{animation:vp-sheet-left .4s cubic-bezier(.2,.9,.3,1)}
.vp-root .anim-sheet-out{animation:vp-sheet-right .26s cubic-bezier(.5,0,.75,0) forwards}
}
.vp-root .vp-video{transform:translateZ(0);backface-visibility:hidden;will-change:transform;contain:paint}
.vp-root .range{-webkit-appearance:none;appearance:none;background:transparent;height:20px;cursor:pointer}
.vp-root .range::-webkit-slider-runnable-track{height:4px;border-radius:99px;background:linear-gradient(to right,var(--color-foreground) var(--p,0%),color-mix(in oklab,var(--color-foreground) 22%,transparent) var(--p,0%))}
.vp-root .range::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-5px;border-radius:99px;background:var(--color-foreground);box-shadow:0 1px 4px color-mix(in oklab,var(--color-background) 40%,transparent);transition:transform .15s}
.vp-root .range::-moz-range-track{height:4px;border-radius:99px;background:color-mix(in oklab,var(--color-foreground) 22%,transparent)}
.vp-root .range::-moz-range-progress{height:4px;border-radius:99px;background:var(--color-foreground)}
.vp-root .range::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:99px;background:var(--color-foreground)}
@media (orientation:portrait){
.vp-root .vp-fullscreen .vp-video{inset:0;width:100%;height:100%;object-fit:contain;object-position:center 42%}
.vp-root .vp-fullscreen .vp-center-controls{top:42%;gap:3.5rem}
.vp-root .vp-fullscreen .vp-center-controls button{transform:scale(1.12)}
.vp-root .vp-fullscreen .vp-subtitles{top:calc(42% + 28.125vw + 1rem);bottom:auto;transform:none;padding-left:1.25rem;padding-right:1.25rem}
.vp-root .vp-fullscreen .vp-top-shade{height:9rem}
.vp-root .vp-fullscreen .vp-controls-bottom{padding-bottom:max(2rem,calc(env(safe-area-inset-bottom,0px) + 1rem));padding-left:1.1rem;padding-right:1.1rem}
}
@media (orientation:landscape){
.vp-root .vp-fullscreen .vp-video{inset:0;height:100%;width:100%;object-fit:contain;object-position:center}
.vp-root .vp-fullscreen .vp-top-shade{height:56px}
.vp-root .vp-fullscreen .vp-bottom-shade{height:70px}
.vp-root .vp-fullscreen .vp-controls-top{padding-top:max(.5rem,env(safe-area-inset-top,0px));padding-right:max(1rem,env(safe-area-inset-right,0px));padding-left:max(1rem,env(safe-area-inset-left,0px))}
.vp-root .vp-fullscreen .vp-controls-bottom{padding-right:max(1rem,env(safe-area-inset-right,0px));padding-bottom:max(.5rem,env(safe-area-inset-bottom,0px));padding-left:max(1rem,env(safe-area-inset-left,0px))}
}
@media (prefers-reduced-motion: reduce){.vp-root *,.vp-root *::before,.vp-root *::after{animation-duration:.01ms!important;animation-delay:0ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
.vp-root .vp-bar{display:flex;align-items:center;justify-content:space-around;gap:.5rem;margin-top:.35rem;overflow-x:auto;scrollbar-width:none}
.vp-root .vp-bar::-webkit-scrollbar{display:none}
.vp-root .vp-bar button{display:flex;align-items:center;gap:.4rem;flex-shrink:0;min-height:40px;padding:0 .35rem;font-size:.82rem;font-weight:600;color:var(--color-foreground);background:transparent;border:0}
.vp-root .vp-bar button:active{opacity:.6}.vp-root .vp-bar button[aria-pressed="true"]{color:var(--player-accent)}
@media(orientation:portrait) and (max-width:600px){.vp-root .vp-bar button span{display:none}}
.vp-root .vp-chapters{display:flex;flex-direction:column;gap:.75rem;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:.25rem 0 .75rem}
.vp-root .vp-chapters::-webkit-scrollbar{display:none}
.vp-root .vp-chapter-entry{min-width:0}
.vp-root .vp-chapter{display:grid;grid-template-columns:88px minmax(0,1fr) 18px;align-items:center;gap:.6rem;width:100%;height:auto;min-height:0;padding:0;border:0;border-radius:0;background:transparent;color:var(--color-muted-foreground);text-align:left;white-space:normal}
.vp-root .vp-chapter:hover{background:transparent;color:var(--color-foreground)}
.vp-root .vp-chapter[aria-current="true"]{background:transparent;color:var(--color-foreground);border:0}
.vp-root .vp-chapter-art{position:relative;display:grid;place-items:center;aspect-ratio:16/9;overflow:hidden;border-radius:5px;background:var(--color-secondary)}
.vp-root .vp-chapter-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.vp-root .vp-chapter-play{position:relative;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:color-mix(in oklab,var(--player-background) 65%,transparent);color:var(--color-foreground);border:1px solid color-mix(in oklab,var(--color-foreground) 65%,transparent)}
.vp-root .vp-chapter[aria-current="true"] .vp-chapter-art::after{content:'';position:absolute;inset:auto 0 0;height:4px;background:var(--player-accent)}
.vp-root .vp-chapter-info{min-width:0;display:flex;flex-direction:column;gap:.25rem}
.vp-root .vp-chapter-info strong{font-size:.8125rem;font-weight:600;line-height:1.35;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vp-root .vp-chapter-info small{font-size:.6875rem;font-weight:400;color:var(--color-muted-foreground);line-height:1.4}
.vp-root .vp-chapter-description{margin:.4rem 0 0;font-size:.75rem;line-height:1.5;color:var(--color-muted-foreground);overflow-wrap:anywhere}
.vp-root .vp-panel.vp-chapters-panel{display:flex;flex-direction:column;height:72%;max-height:72%!important;overflow:hidden;padding:.75rem!important}
.vp-root .vp-chapters-content{display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden}
.vp-root .vp-chapters-panel .vp-sheet-handle{flex-shrink:0}
.vp-root .vp-chapters-panel .vp-panel-header button{width:32px;height:32px}
.vp-root .vp-chapter>svg{width:16px;height:16px}
.vp-root .vp-chapters-panel .vp-panel-header{position:relative;top:auto;flex-shrink:0;margin:0 0 .5rem;padding:0 0 .5rem;background:color-mix(in oklab,var(--color-foreground) 13%,var(--color-background))!important}
.vp-root .vp-chapters-panel .vp-panel-header h3{text-align:left;white-space:normal;overflow-wrap:anywhere;font-size:.875rem;line-height:1.35;letter-spacing:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media(orientation:landscape),(min-width:768px){.vp-root .vp-panel.vp-chapters-panel{width:min(330px,38vw)!important;height:100%;max-height:100%!important}}
.vp-root .vp-panel{border:0!important;box-shadow:none!important;background:linear-gradient(to bottom,color-mix(in oklab,var(--color-background) 25%,transparent),color-mix(in oklab,var(--color-background) 82%,transparent) 40%)!important;backdrop-filter:blur(26px) saturate(140%)}
.vp-root .vp-row{min-height:3.4rem!important;padding:.6rem .4rem!important}
.vp-root .vp-row+.vp-row{border-top:0!important}
.vp-root .vp-section-label{display:none}
.vp-root .vp-option{border:0!important;background:transparent!important;gap:.9rem;align-items:flex-start;padding:.75rem .4rem!important}
.vp-root .vp-radio{flex:0 0 auto;width:1.25rem;height:1.25rem;margin-top:.15rem;border-radius:99px;border:2px solid var(--color-foreground);box-sizing:border-box}
.vp-root .vp-radio[data-on="true"]{border-color:var(--color-foreground);background:radial-gradient(circle,var(--color-foreground) 0 38%,transparent 42%)}
.vp-root .vp-panel-header h3{text-align:center}
.vp-root .vp-panel-header{background:transparent!important;backdrop-filter:none!important}
.vp-root .vp-panel-backdrop{background:transparent!important}
@media(orientation:landscape),(min-width:768px){.vp-root .vp-panel{inset:0 0 0 auto!important;border-radius:0!important;width:min(460px,58vw)!important;max-height:none!important;padding-left:3.5rem!important;background:linear-gradient(to right,transparent,color-mix(in oklab,var(--color-background) 78%,transparent) 22%,color-mix(in oklab,var(--color-background) 92%,transparent))!important;-webkit-mask-image:linear-gradient(to right,transparent,#000 16%);mask-image:linear-gradient(to right,transparent,#000 16%)}}
.vp-root .vp-panel.vp-panel{background:color-mix(in oklab,var(--color-foreground) 13%,var(--color-background))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;-webkit-mask-image:none!important;mask-image:none!important}
`;

/* ===================== ÍCONOS ===================== */
type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 22): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
});
const I = {
  PlayIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2.2} fill="currentColor"><path d="M8 5.6c0-.86.93-1.4 1.68-.97l9.4 5.4c.75.43.75 1.51 0 1.94l-9.4 5.4c-.75.43-1.68-.11-1.68-.97V5.6Z" /></svg>),
  PauseIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} stroke="none" fill="currentColor"><rect x="6" y="4" width="4.2" height="16" rx="1.4" /><rect x="13.8" y="4" width="4.2" height="16" rx="1.4" /></svg>),
  Seek: ({ size, dir, ...p }: P & { dir: 1 | -1 }) => (
    <svg {...base(size)} {...p} strokeWidth={1.7}>
      <g transform={dir === 1 ? "translate(24 0) scale(-1 1)" : undefined}><path d="M5.2 8.6A8 8 0 1 1 4 12.6" /><path d="M4.6 4.4v4.4H9" /></g>
      <text x="12" y="15.6" textAnchor="middle" fontSize="7.4" fontWeight="700" fill="currentColor" stroke="none" fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Rounded', system-ui, sans-serif">10</text>
    </svg>),
  VolumeIcon: ({ size, level = 1, ...p }: P & { level?: number }) => (
    <svg {...base(size)} {...p}>
      <path d="M3.5 9.6v4.8c0 .5.4.9.9.9h2.7l4.3 3.6c.6.5 1.5.07 1.5-.7V5.8c0-.77-.9-1.2-1.5-.7L7.1 8.7H4.4c-.5 0-.9.4-.9.9Z" fill="currentColor" stroke="none" />
      {level === 0 ? (<><path d="m16.5 9.5 5 5" /><path d="m21.5 9.5-5 5" /></>) : (<><path d="M16 9.2a4 4 0 0 1 0 5.6" />{level > 0.5 && <path d="M18.7 6.5a7.8 7.8 0 0 1 0 11" />}</>)}
    </svg>),
  ExpandIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M14.5 4h5.5v5.5" /><path d="M20 4l-6 6" /><path d="M9.5 20H4v-5.5" /><path d="M4 20l6-6" /></svg>),
  CollapseIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M20 10h-6V4" /><path d="M14 10l6-6" /><path d="M4 14h6v6" /><path d="M10 14l-6 6" /></svg>),
  PipIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M20.5 11V7.5a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 7.5v8A2.5 2.5 0 0 0 6 18h3" /><rect x="12" y="13" width="9.5" height="7" rx="1.8" fill="currentColor" stroke="none" /><path d="M7 8.5l3.2 3.2M7 11.7V8.5h3.2" strokeWidth={1.6} /></svg>),
  GearIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></svg>),
  SubtitlesIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><path d="M3 4h18v13H9l-4 3v-3H3Z" /><path d="M7 9h4M13 9h4M7 13h10" /></svg>),
  QualityIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><rect x="2" y="4" width="20" height="14" rx="2" /><path d="m10 9 4 3-4 3V9Z" /></svg>),
  SpeedIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4.5 18a9 9 0 1 1 15 0" /><path d="m12 14 3.5-4" /><circle cx="12" cy="14" r="1.2" /></svg>),
  ServerIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><rect x="3" y="4" width="18" height="6" rx="2" /><rect x="3" y="14" width="18" height="6" rx="2" /><circle cx="7" cy="7" r="1" fill="currentColor" stroke="none" /><circle cx="7" cy="17" r="1" fill="currentColor" stroke="none" /></svg>),
  FontIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 20 9.5 4h1L16 20" /><path d="M6.5 14h7" /><path d="M17 20v-7" /><path d="M17 13h2.5a2 2 0 0 1 0 4H17" /></svg>),
  ChaptersIcon: ({ size = 22, ...p }: P) => (<svg {...base(size)} {...p}><rect x="3" y="9" width="14" height="11" rx="1.5" /><path d="M7 6h13v10M10 3h11v9" /></svg>),
  NextIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} stroke="none" fill="currentColor"><path d="M4.5 6.1c0-.95 1.04-1.53 1.84-1.03l9.2 5.9a1.22 1.22 0 0 1 0 2.06l-9.2 5.9c-.8.5-1.84-.08-1.84-1.03V6.1Z" /><rect x="17" y="4.6" width="2.8" height="14.8" rx="1.2" /></svg>),
  CloseIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2}><path d="M6 6l12 12M18 6 6 18" /></svg>),
  ChevronRightIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2}><path d="m9.5 5.5 6.5 6.5-6.5 6.5" /></svg>),
  ChevronLeftIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2.1}><path d="M15 5.5 8.5 12l6.5 6.5" /></svg>),
  CheckIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2.2}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>),
  SunIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>),
  AutoIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 8a7 7 0 0 1 11.8-1L20 12M4 12l2.1 5a7 7 0 0 0 11.8-1" /></svg>),
  ResetIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M3.5 8V3.5M3.5 8H8" /><path d="M4.6 16.5a8 8 0 1 0 .2-9.2L3.5 8" /></svg>),
  SkipIntroIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m9 9 4 3-4 3V9ZM16 9v6" /></svg>),
};

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const fmt = (s: number) => {
  if (!isFinite(s) || s < 0) return "00:00";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m).padStart(2, "0")) + `:${String(x).padStart(2, "0")}`;
};
let fsCarry = 0;
const LANDSCAPE_PHONE = "(orientation: landscape) and (max-height: 520px)";

type Panel = null | "settings" | "subtitles" | "font" | "quality" | "speed" | "server" | "chapters";

function Btn({ label, onClick, children, className = "" }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <Button variant="player" type="button" aria-label={label} title={label} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`press grid place-items-center rounded-full text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring p-0 [&_svg]:size-auto ${className}`}>
      {children}
    </Button>
  );
}

export type VideoPlayerProps = {
  source: ZenSource | null; servers: ZenServer[]; poster?: string; loadingMsg?: string | null; errorMsg?: string | null;
  startAt?: number; title?: string | undefined; seriesTitle?: string; onBack?: () => void;
  onPickServer: (id: string) => void; autoServer?: boolean; selectedServer?: string; onFail: (at: number) => void; onNext?: (() => void) | undefined;
  episodes?: { number: number; title?: string | null; image?: string | null; description?: string | null; synopsis?: string | null; duration?: number | null; hasSub?: boolean; hasDub?: boolean }[]; episode?: number; onEpisode?: (episode: number) => void;
  skip?: { start: number; end: number } | null | undefined;
  onProgress: (t: number, d: number) => void; onNearEnd: () => void; onEnded: () => void;
};

export function VideoPlayer(props: VideoPlayerProps) {
  const { source, servers, startAt = 0, onProgress, onNearEnd, onEnded } = props;
  const prefs = usePrefs();
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const hideT = useRef(0), hudT = useRef(0);
  const failRef = useRef(props.onFail); failRef.current = props.onFail;
  const mediaFailure = useRef<ReturnType<typeof playbackFailure> | null>(null);
  const nearSent = useRef(false), lastSave = useRef(0);

  const [speed, setSpeedS] = useState(1);
  const speedRef = useRef(1); speedRef.current = speed;
  const speedTransition = useRef<() => void>(() => {});
  const iosSpeed = useRef(false);
  useEffect(() => { iosSpeed.current = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }, []);
  const holdReset = useRef(0);
  useEffect(() => () => { speedTransition.current(); window.clearTimeout(holdReset.current); }, []);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [time, setTime] = useState(0);
  const [scrubPreview, setScrubPreview] = useState<number | null>(null);
  const scrubRef = useRef<number | null>(null);
  const rangeDragging = useRef(false);
  const [dur, setDur] = useState(0);
  const [volume, setVolumeS] = useState(1);
  const [muted, setMuted] = useState(false);
  const [bright, setBright] = useState(1);
  const [fs, setFs] = useState(false);
  const fsRef = useRef(fs); fsRef.current = fs;
  // Phone turned sideways: the player fills the whole screen automatically, like any video app.
  const [sideways, setSideways] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [rotationHint, setRotationHint] = useState(false);
  const rotationT = useRef(0);
  const landscapeExit = useRef(false);
  const wasSideways = useRef(false);
  const dismissRotation = useCallback(() => {
    window.clearTimeout(rotationT.current); setRotationHint(false);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia(LANDSCAPE_PHONE);
    const orientation = window.matchMedia("(orientation: landscape)");
    const on = () => {
      if (!mq.matches) {
        landscapeExit.current = false;
        if (wasSideways.current) { setFs(false); fsCarry = 0; }
      } else dismissRotation();
      wasSideways.current = mq.matches;
      setSideways(mq.matches && !landscapeExit.current); setLandscape(orientation.matches);
    };
    on(); mq.addEventListener("change", on); orientation.addEventListener("change", on);
    return () => { mq.removeEventListener("change", on); orientation.removeEventListener("change", on); };
  }, [dismissRotation]);
  useEffect(() => { if (Date.now() - fsCarry < 4000) setFs(true); }, []);
  useEffect(() => () => window.clearTimeout(rotationT.current), []);
  const immersive = fs || sideways;
  // True only while the browser's real Fullscreen API is active, so iOS video events cannot reset the emulated mode.
  const nativeFsRef = useRef(false);
  useEffect(() => () => { fsCarry = fsRef.current ? Date.now() : 0; }, []);
  const [show, setShow] = useState(true);
  const showRef = useRef(true); showRef.current = show;
  const [panel, setPanel] = useState<Panel>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelOut, setPanelOut] = useState(false);
  const [panelDir, setPanelDir] = useState<1 | -1>(1);
  const [nav, setNav] = useState(false);
  const [flash, setFlash] = useState<null | { k: number; side: "l" | "r" | "c"; on?: boolean; n?: number }>(null);
  const [hud, setHud] = useState<string | null>(null);
  const [levels, setLevels] = useState<{ id: number; label: string }[]>([]);
  const [level, setLevel] = useState(-1);
  const [subIdx, setSubIdx] = useState(0);
  const [cue, setCue] = useState("");

  const showHud = useCallback((t: string) => { setHud(t); window.clearTimeout(hudT.current); hudT.current = window.setTimeout(() => setHud(null), 900); }, []);
  const poke = useCallback(() => {
    setShow(true); window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => {
      const el = video.current;
      if (el && scrubRef.current === null && shouldAutoHideControls(el.paused)) setShow(false);
    }, controlsHideDelay(landscape));
  }, [landscape]);

  /* --- Mini pantalla al deslizar: un segundo video, en la calidad más baja, muestra el fotograma del punto elegido. --- */
  const preview = useRef<HTMLVideoElement>(null);
  const previewHls = useRef<{ destroy: () => void } | null>(null);
  const previewSrc = useRef<string | null>(null);
  const [previewOk, setPreviewOk] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const previewSync = useRef<ReturnType<typeof createScrubPreviewSync> | null>(null);
  if (!previewSync.current) previewSync.current = createScrubPreviewSync(() => preview.current, (at) => { setPreviewTime(at); setPreviewOk(true); });
  const previewRaf = useRef(0);
  const pushPreview = () => previewSync.current?.flush();
  const armPreview = () => {
    const el = preview.current;
    if (!el || !source || previewSrc.current === source.src) return;
    const src = source.src; previewSrc.current = src;
    if (source.type === "mp4" || el.canPlayType("application/vnd.apple.mpegurl")) { el.src = src; el.load(); return; }
    void import("hls.js").then(({ default: Hls }) => {
      if (previewSrc.current !== src || !Hls.isSupported() || !preview.current) return;
      const h = new Hls({ startLevel: 0, maxBufferLength: 2, maxMaxBufferLength: 4, backBufferLength: 0 });
      h.on(Hls.Events.MANIFEST_PARSED, () => { h.autoLevelCapping = 0; h.currentLevel = 0; });
      h.on(Hls.Events.ERROR, (_e: unknown, d: any) => { if (d.fatal) { h.destroy(); if (previewHls.current === h) previewHls.current = null; setPreviewOk(false); } });
      h.loadSource(src); h.attachMedia(preview.current); previewHls.current = h;
    }).catch(() => { /* The time label still guides the seek. */ });
  };
  useEffect(() => () => {
    cancelAnimationFrame(previewRaf.current); previewRaf.current = 0; previewSync.current?.reset();
    previewHls.current?.destroy(); previewHls.current = null; previewSrc.current = null;
    const el = preview.current; if (el?.getAttribute("src")) { el.removeAttribute("src"); el.load(); }
    setPreviewOk(false);
  }, [source?.src]);

  const previewScrub = (target: number) => {
    scrubRef.current = target;
    armPreview(); previewSync.current?.request(target);
    if (!previewRaf.current) previewRaf.current = requestAnimationFrame(() => {
      previewRaf.current = 0; setScrubPreview(scrubRef.current); pushPreview();
    });
    setShow(true); window.clearTimeout(hideT.current);
  };
  const finishScrub = (commit: boolean) => {
    const target = scrubRef.current;
    if (commit && target !== null && video.current) {
      video.current.currentTime = target; setTime(target);
      onProgress(target, video.current.duration || 0);
    }
    cancelAnimationFrame(previewRaf.current); previewRaf.current = 0; previewSync.current?.reset();
    scrubRef.current = null; rangeDragging.current = false; setScrubPreview(null); poke();
  };

  /* --- Fuente: HLS con hls.js, MP4 / HLS nativo en Safari. Reanuda en startAt y salta a respaldo si falla. --- */
  useEffect(() => {
    const el = video.current;
    if (!el || !source) return;
    scrubRef.current = null; rangeDragging.current = false; setScrubPreview(null);
    setWaiting(true); setLevels([]); setLevel(-1); setSubIdx(source.subtitles.length ? 0 : -1); setCue("");
    nearSent.current = false;
    let alive = true, started = false;
    const failure = playbackFailure((at) => failRef.current(at), () => el.currentTime, startAt);
    mediaFailure.current = failure;
    setPlaybackSpeed(el, speedRef.current);
    const resume = () => { if (startAt > 1 && Math.abs(el.currentTime - startAt) > 1) el.currentTime = startAt; setPlaybackSpeed(el, speedRef.current); };
    el.addEventListener("loadedmetadata", resume, { once: true });
    // A slow first fragment is not a dead server: only real silence replaces the source.
    const watch = startupWatch(() => { if (alive && !started) failure.fail(); });
    const onCan = () => { started = true; watch.done(); };
    const onSign = () => watch.progress();
    const onPlayTap = () => watch.release();
    el.addEventListener("canplay", onCan); el.addEventListener("playing", onCan);
    for (const ev of ["loadedmetadata", "loadeddata", "progress"]) el.addEventListener(ev, onSign);
    el.addEventListener("play", onPlayTap);
    // Autoplay refused (iPhone needs a tap): show Play instead of discarding a working server.
    const tryPlay = () => void el.play().catch((e: unknown) => {
      if (!alive || !isAutoplayBlocked(e)) return;
      watch.hold(); setWaiting(false); setShow(true);
    });
    let freeze = 0, nudged = false;
    const onWait = () => { window.clearTimeout(freeze); if (!started) return; freeze = window.setTimeout(() => {
      if (!alive || el.paused || el.readyState >= 3 || el.seeking || document.hidden) return;
      if (!nudged) { nudged = true; hlsRef.current?.startLoad(el.currentTime); onWait(); return; }
      failure.fail();
    }, BUFFER_TIMEOUT_MS); };
    const onFlow = () => { window.clearTimeout(freeze); nudged = false; };
    el.addEventListener("waiting", onWait); el.addEventListener("playing", onFlow); el.addEventListener("timeupdate", onFlow);
    el.preload = "auto";
    if (source.type === "mp4" || el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = source.src; tryPlay();
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (!alive) return;
        if (!Hls.isSupported()) { failure.fail(); return; }
        const h = new Hls({ startFragPrefetch: true, capLevelToPlayerSize: true, maxBufferLength: 45, maxMaxBufferLength: 120, backBufferLength: 30, maxBufferHole: 0.5, nudgeMaxRetry: 8, fragLoadingMaxRetry: 8, levelLoadingMaxRetry: 6, manifestLoadingMaxRetry: 4 });
        let mediaRetry = 0, netRetry = 0;
        h.on(Hls.Events.ERROR, (_e: unknown, d: any) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 1) return h.recoverMediaError();
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && netRetry++ < 1) return h.startLoad(el.currentTime);
          failure.fail();
        });
        h.on(Hls.Events.MANIFEST_PARSED, () => {
          setLevels(h.levels.map((l: any, i: number) => ({ id: i, label: l.height ? `${l.height}p` : `${Math.round((l.bitrate || 0) / 1000)}k` })).reverse());
          watch.progress(); tryPlay();
        });
        h.on(Hls.Events.LEVEL_LOADED, onSign); h.on(Hls.Events.FRAG_LOADED, onSign);
        h.loadSource(source.src); h.attachMedia(el); hlsRef.current = h;
      }).catch(() => { if (alive) failure.fail(); });
    }
    return () => {
      speedTransition.current();
      failure.cancel();
      if (mediaFailure.current === failure) mediaFailure.current = null;
      alive = false; watch.done(); window.clearTimeout(freeze);
      el.removeEventListener("playing", onCan); el.removeEventListener("play", onPlayTap);
      for (const ev of ["loadedmetadata", "loadeddata", "progress"]) el.removeEventListener(ev, onSign);
      el.removeEventListener("waiting", onWait); el.removeEventListener("playing", onFlow); el.removeEventListener("timeupdate", onFlow);
      el.removeEventListener("loadedmetadata", resume); el.removeEventListener("canplay", onCan);
      hlsRef.current?.destroy(); hlsRef.current = null; el.removeAttribute("src"); el.load();
    };
  }, [source, startAt]);

  /* --- Subtítulos dibujados por nosotros (respetan fuente y tamaño). --- */
  useEffect(() => {
    const el = video.current; if (!el) return;
    const tracks = Array.from(el.textTracks);
    tracks.forEach((t, i) => { t.mode = i === subIdx ? "hidden" : "disabled"; });
    const t = tracks[subIdx];
    if (!t) { setCue(""); return; }
    const on = () => setCue(Array.from(t.activeCues ?? []).map((c: any) => c.text).join("\n").replace(/<[^>]+>/g, ""));
    t.addEventListener("cuechange", on);
    return () => t.removeEventListener("cuechange", on);
  }, [subIdx, source]);

  /* --- Pantalla completa (emulada en iOS para no abrir QuickTime). --- */
  useEffect(() => {
    const el = video.current as any; if (!el) return;
    const on = () => { try { el.webkitExitFullscreen?.(); } catch { /* */ } setFs(true); };
    el.addEventListener("webkitbeginfullscreen", on);
    return () => el.removeEventListener("webkitbeginfullscreen", on);
  }, []);
  useEffect(() => {
    if (!immersive) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [immersive]);
  useEffect(() => {
    const on = () => {
      const active = !!(document.fullscreenElement || (document as any).webkitFullscreenElement);
      if (active) { nativeFsRef.current = true; return; }
      // Only leave when the user exits a real fullscreen (Android/desktop); emulated iOS fullscreen stays on.
      if (nativeFsRef.current) { nativeFsRef.current = false; landscapeExit.current = true; setSideways(false); setFs(false); fsCarry = 0; }
    };
    document.addEventListener("fullscreenchange", on); document.addEventListener("webkitfullscreenchange", on);
    return () => { document.removeEventListener("fullscreenchange", on); document.removeEventListener("webkitfullscreenchange", on); };
  }, []);
  const toggleFs = async () => {
    const mobile = window.matchMedia("(any-pointer: coarse)").matches || window.matchMedia("(max-width: 600px)").matches;
    const action = fullscreenAction(immersive, mobile, landscape);
    if (action === "prompt") {
      window.clearTimeout(rotationT.current); setRotationHint(true);
      rotationT.current = window.setTimeout(() => setRotationHint(false), 3500);
      poke(); return;
    }
    dismissRotation();
    const next = action === "enter";
    landscapeExit.current = !next; setSideways(false); setFs(next);
    if (!next) fsCarry = 0;
    try {
      if (next) { const el = wrap.current; if (el?.requestFullscreen && document.fullscreenEnabled && !document.fullscreenElement) await el.requestFullscreen().catch(() => {}); }
      else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    } catch { /* no permitido */ }
    poke();
  };
  const pip = async () => {
    const el = video.current as any; if (!el) return;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else if (el.requestPictureInPicture) await el.requestPictureInPicture(); else el.webkitSetPresentationMode?.("picture-in-picture"); } catch { showHud("PiP no disponible"); }
  };

  useEffect(() => () => { window.clearTimeout(hideT.current); window.clearTimeout(hudT.current); }, []);
  useEffect(() => { if (!playing) { setShow(true); window.clearTimeout(hideT.current); } else poke(); }, [playing, poke]);
  useEffect(() => { if (!panelOut) return; const t = setTimeout(() => { setPanel(null); setPanelOut(false); }, 300); return () => clearTimeout(t); }, [panelOut]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 650); return () => clearTimeout(t); }, [flash]);

  useEffect(() => {
    if (!panel) return;
    const previous = document.activeElement;
    const el = panelRef.current;
    el?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !el) return;
      const nodes = Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]'));
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first && last) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
    };
    el?.addEventListener("keydown", trap);
    return () => { el?.removeEventListener("keydown", trap); if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, [panel]);

  const openPanel = (p: Panel, dir: 1 | -1 = 1) => { setNav(panel !== null); setPanelDir(dir); setPanelOut(false); setPanel(p); poke(); };
  const closePanel = () => { if (panel) setPanelOut(true); poke(); };

  const toggle = () => { const v = video.current; if (!v) return; if (v.paused) void v.play().catch(() => {}); else v.pause(); poke(); };
  const seek = (d: number) => { const v = video.current; if (!v) return; v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d)); setFlash({ k: Date.now(), side: d < 0 ? "l" : "r" }); poke(); };
  const setSpeed = (r: number) => { speedTransition.current(); if (video.current) setPlaybackSpeed(video.current, r); speedRef.current = r; setSpeedS(r); };
  const setVolume = (x: number) => { const n = Math.max(0, Math.min(1, x)); const v = video.current; if (v) { v.volume = n; v.muted = n === 0; } setVolumeS(n); setMuted(n === 0); };
  const toggleMute = () => { const v = video.current; if (!v) return; v.muted = !v.muted; setMuted(v.muted); poke(); };
  const pickLevel = (id: number) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setLevel(id); };

  /* --- Gestos: toque = controles, doble toque = ±10 s, mantener = 2x, deslizar lateral = brillo / volumen. --- */
  type G = { id: number; x: number; y: number; w: number; h: number; mode: null | "hold" | "bright" | "vol" | "scrub" | "dead"; base: number; timer: number; prev: number };
  const g = useRef<G | null>(null);
  // Android/Safari fire compatibility mouse events after a tap; without this guard the synthetic
  // mousemove re-shows the controls a beat before the tap handler reads them, so a tap that should
  // reveal the controls hides them instead.
  const lastTouch = useRef(0);
  const markTouch = (t: string) => { if (t !== "mouse") lastTouch.current = Date.now(); };
  const pokeFromMouse = useCallback((e: RME<HTMLDivElement>) => {
    const pt = (e.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
    if (pt && pt !== "mouse") return;
    if (Date.now() - lastTouch.current < 800) return;
    poke();
  }, [poke]);
  const lastTap = useRef<{ t: number; side: number; timer: number }>({ t: 0, side: 0, timer: 0 });
  const holdRef = useRef(false);
  const holdBadge = useRef<HTMLDivElement>(null);
  const endHold = (s: G) => {
    speedTransition.current();
    const v = video.current; if (v) speedTransition.current = transitionPlaybackSpeed(v, s.prev, iosSpeed.current);
    window.clearTimeout(holdReset.current);
    holdReset.current = window.setTimeout(() => { holdRef.current = false; }, 300);
    holdBadge.current?.removeAttribute("data-on");
  };
  const onDown = (e: RPE<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    markTouch(e.pointerType);
    if (g.current) { const s = g.current; window.clearTimeout(s.timer); if (s.mode === "hold") endHold(s); if (s.mode === "scrub") finishScrub(false); s.mode = "dead"; return; }
    const r = e.currentTarget.getBoundingClientRect();
    const st: G = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height, mode: null, base: video.current?.currentTime ?? 0, timer: 0, prev: speedRef.current };
    st.timer = window.setTimeout(() => {
      const v = video.current;
      if (!g.current || g.current.mode || !v || v.paused) return;
      window.clearTimeout(lastTap.current.timer);
      window.clearTimeout(holdReset.current);
      g.current.mode = "hold"; holdRef.current = true;
      speedTransition.current();
      speedTransition.current = transitionPlaybackSpeed(v, 2, iosSpeed.current);
      holdBadge.current?.setAttribute("data-on", "");
    }, 450);
    g.current = st;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
  };
  const onMove = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId || s.mode === "hold" || s.mode === "dead") return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - r.left - s.x, dy = e.clientY - r.top - s.y;
    if (!s.mode) {
      if (s.y >= s.h * 0.5 && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) && Number.isFinite(video.current?.duration) && (video.current?.duration ?? 0) > 0) {
        window.clearTimeout(s.timer); window.clearTimeout(lastTap.current.timer); s.mode = "scrub";
      } else if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.3) {
        window.clearTimeout(s.timer);
        if (s.x < s.w * 0.4) { s.mode = "bright"; s.base = bright; }
        else if (s.x > s.w * 0.6) { s.mode = "vol"; s.base = muted ? 0 : volume; }
        else s.mode = "dead";
      } else if (Math.abs(dx) > 14) { window.clearTimeout(s.timer); s.mode = "dead"; }
      if (s.mode !== "scrub") return;
    }
    if (s.mode === "scrub") {
      previewScrub(scrubTarget(s.base, dx, s.w, video.current?.duration ?? 0));
      return;
    }
    const delta = -dy / (s.h * 0.75);
    if (s.mode === "bright") { const b = Math.max(0.2, Math.min(1.5, s.base + delta)); setBright(b); showHud(`Brillo ${Math.round(b * 100)}%`); }
    else if (s.mode === "vol") { const n = Math.max(0, Math.min(1, s.base + delta)); setVolume(n); showHud(`Volumen ${Math.round(n * 100)}%`); }
  };
  const onUp = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    markTouch(e.pointerType);
    g.current = null; window.clearTimeout(s.timer);
    if (s.mode === "hold") { endHold(s); return; }
    if (s.mode === "scrub") {
      const r = e.currentTarget.getBoundingClientRect();
      previewScrub(scrubTarget(s.base, e.clientX - r.left - s.x, s.w, video.current?.duration ?? 0));
      finishScrub(true); return;
    }
    if (s.mode) return;
    if (rotationHint) { dismissRotation(); return; }
    if (panel) { closePanel(); return; }
    const coarse = e.pointerType !== "mouse";
    const side = s.x < s.w * 0.35 ? -1 : s.x > s.w * 0.65 ? 1 : 0;
    const now = Date.now(), lt = lastTap.current;
    if (side && lt.side === side && now - lt.t < 300) {
      window.clearTimeout(lt.timer); lastTap.current = { t: now, side, timer: 0 };
      seek(side * 10); return;
    }
    window.clearTimeout(lt.timer);
    lastTap.current = { t: now, side, timer: window.setTimeout(() => {
      if (!coarse) { toggle(); return; }
      if (showRef.current && video.current && !video.current.paused) { window.clearTimeout(hideT.current); setShow(false); return; }
      poke();
    }, side ? 300 : 0) };
  };
  const onCancel = () => { const s = g.current; if (!s) return; lastTouch.current = Date.now(); window.clearTimeout(s.timer); if (s.mode === "hold") endHold(s); if (s.mode === "scrub") finishScrub(false); g.current = null; };

  /* --- Teclado en escritorio. --- */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if ((t && (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range" || t.tagName === "TEXTAREA" || t.isContentEditable)) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (panel) { if (e.key === "Escape") { e.preventDefault(); closePanel(); } return; }
      if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowLeft" || e.key === "j") { e.preventDefault(); seek(-10); }
      else if (e.key === "ArrowRight" || e.key === "l") { e.preventDefault(); seek(10); }
      else if (e.key === "f") void toggleFs();
      else if (e.key === "m") toggleMute();
      else if (e.key === "Escape") { closePanel(); dismissRotation(); if (immersive) void toggleFs(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });

  /* --- Saltar intro y siguiente episodio. --- */
  const skipped = useRef(false);
  useEffect(() => { skipped.current = false; }, [source?.src]);
  useEffect(() => {
    const sk = props.skip;
    if (!prefs.autoSkip || !sk || skipped.current || !video.current) return;
    if (time >= sk.start && time < sk.end - 1) { skipped.current = true; video.current.currentTime = Math.min(dur || sk.end, sk.end); showHud("Intro saltada"); }
  }, [time, prefs.autoSkip, props.skip, dur, showHud]);
  const handleEnded = () => { if (props.onNext && prefs.autoNext) props.onNext(); else onEnded(); };

  const subs = source?.subtitles ?? [];
  const subLabel = source?.burned ? "Español · Integrados" : subIdx < 0 ? "Desactivados" : subs[subIdx]?.label ?? "Desactivados";
  const font = SUB_FONTS.find((f) => f.id === prefs.subFont) ?? { id: "sans", label: "Sans", css: "sans-serif" };
  const big = prefs.subSize === "lg";
  const subStyle = subtitleStyle(prefs, font.css);
  const displayTime = scrubPreview ?? time;
  const pct = dur ? (displayTime / dur) * 100 : 0;
  const volLevel = muted ? 0 : volume;
  const [cropFill, setCropFill] = useState(false);
  const visible = !rotationHint && (show || !playing || waiting || panel !== null);
  const loading = (waiting || !source) && !props.errorMsg && !holdRef.current;
  const qualityLabel = level < 0 ? "Auto" : levels.find((l) => l.id === level)?.label ?? "Auto";
  const curServer = servers.find((s) => s.id === (props.selectedServer || source?.id))?.label ?? source?.label ?? "—";

  return (
    <div className="vp-root h-full w-full" data-immersive={immersive} onContextMenu={(e) => e.preventDefault()}>
      <style>{PLAYER_CSS}</style>
      <div ref={wrap} onMouseMove={pokeFromMouse}
        className={`vp-stage group relative w-full overflow-hidden ${immersive ? "vp-fullscreen fixed inset-0 z-[9999] h-[100dvh] w-screen" : "h-full aspect-video"} ${visible ? "" : "cursor-none"}`}>
        <video ref={video} playsInline webkit-playsinline="true" x-webkit-airplay="deny" disablePictureInPicture={false} preload="auto"
          controlsList="nofullscreen nodownload noremoteplayback" crossOrigin="anonymous"
          className={`vp-video absolute inset-0 h-full w-full ${cropFill ? "object-cover" : "object-contain"}`}
          style={{ filter: bright !== 1 ? `brightness(${bright})` : undefined }}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onWaiting={() => { if (!holdRef.current) setWaiting(true); }} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
          onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
          onLoadedData={armPreview}
          onError={() => mediaFailure.current?.fail()}
          onEnded={handleEnded}
          onTimeUpdate={(e) => {
            const el = e.currentTarget; setTime(el.currentTime);
            if (el.duration && el.duration - el.currentTime < 180 && !nearSent.current) { nearSent.current = true; onNearEnd(); }
            if (Math.abs(el.currentTime - lastSave.current) >= 10) { lastSave.current = el.currentTime; onProgress(el.currentTime, el.duration || 0); }
          }}>
          {subs.map((s) => <track key={s.src} kind="subtitles" label={s.label} srcLang="es" src={s.src} />)}
        </video>


        <div role="status" aria-label="Vista previa del capítulo" className="vp-scrub-preview" data-on={scrubPreview !== null ? "" : undefined} data-frame={previewOk ? "" : undefined} style={{ ["--p" as string]: `${pct}%` }}>
          <video ref={preview} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} onLoadedData={() => previewSync.current?.settled()} onCanPlay={pushPreview} onSeeked={() => previewSync.current?.settled()} onError={() => { previewSync.current?.reset(); setPreviewOk(false); }} />
          <span>{fmt(previewOk ? previewTime : displayTime)}</span>
        </div>

        {/* capa de gestos */}
        <div className="absolute inset-0 touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
          onDoubleClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType !== "touch" && !("ontouchstart" in window)) void toggleFs(); }} />

        {rotationHint && (
          <div className="vp-rotate-hint" role="status" aria-label="Gira tu dispositivo">
            <svg className="vp-rotate-phone" width="44" height="56" viewBox="0 0 32 40" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="6" y="3" width="20" height="34" rx="4" /><path d="M13 7h6M14 33h4" strokeLinecap="round" />
            </svg>
          </div>
        )}

        {cue && (
          <div className={`vp-subtitles pointer-events-none absolute inset-x-0 flex justify-center px-6 transition-all duration-300 ${prefs.subPos === "high" ? (visible ? "bottom-32 md:bottom-36" : "bottom-16") : visible ? "bottom-24 md:bottom-28" : "bottom-6"}`}>
            <span className={`whitespace-pre-line rounded-lg px-3 py-1 text-center ${big ? "text-lg md:text-2xl" : "text-sm md:text-xl"}`} style={subStyle}>{cue}</span>
          </div>
        )}

        {props.errorMsg && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center"><p className="rounded-2xl bg-background/70 px-4 py-3 text-sm font-medium text-foreground">{props.errorMsg}</p></div>
        )}

        <div ref={holdBadge} className="vp-hold-badge pointer-events-none absolute inset-x-0 top-5 flex justify-center" aria-live="polite"><span className="vp-feedback"><I.SpeedIcon size={16} /> Velocidad 2x</span></div>
        {hud && (
          <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center"><span className="vp-feedback">
            {hud.startsWith("Volumen") ? <I.VolumeIcon size={18} level={volLevel} /> : hud.startsWith("Brillo") ? <I.SunIcon size={18} /> : null}
            {hud}
            {(hud.startsWith("Volumen") || hud.startsWith("Brillo")) && <span className="vp-feedback-meter" aria-hidden="true"><i style={{ width: `${Math.min(100, hud.startsWith("Volumen") ? volLevel * 100 : bright / 1.5 * 100)}%` }} /></span>}
          </span></div>
        )}
        {flash && flash.side !== "c" && (
          <div key={flash.k} className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${flash.side === "l" ? "left-[12%]" : "right-[12%]"}`}>
            <div className="anim-pop grid h-20 w-20 place-items-center rounded-full bg-foreground/20 text-foreground">{flash.side === "l" ? <I.Seek dir={-1} size={30} /> : <I.Seek dir={1} size={30} />}</div>
          </div>
        )}

        {/* overlay */}
        <div className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out ${visible ? "opacity-100" : "opacity-0"}`}>
          <div className="vp-top-shade absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-background/70 to-transparent" />
          <div className="vp-bottom-shade absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background/80 to-transparent" />

          <div className={`vp-controls-top absolute inset-x-0 top-0 flex items-center gap-2 px-3 pt-3 transition-all duration-300 ease-out md:px-6 md:pt-5 ${visible ? "pointer-events-auto translate-y-0" : "-translate-y-5"}`}>
            <Btn label="Volver" onClick={() => { if (immersive) void toggleFs(); else props.onBack?.(); }} className="vp-back h-10 w-10 shrink-0"><svg {...base(26)}><path d="m4 8 8 8 8-8" /></svg></Btn>
            {immersive && props.seriesTitle ? <div className="vp-now"><strong>{props.seriesTitle}</strong>{props.episode != null ? <span>E{props.episode} - {props.episodes?.find((e) => e.number === props.episode)?.title || `Episodio ${props.episode}`}</span> : null}</div> : null}
            {props.onNext ? <Btn label="Siguiente episodio" onClick={() => props.onNext?.()} className="h-10 w-10 shrink-0"><svg {...base(24)}><path d="M6 5v14l10-7Z" fill="currentColor" /><path d="M19 5v14" /></svg></Btn> : null}
            <Btn label="Imagen en imagen" onClick={pip} className="h-10 w-10 shrink-0"><I.PipIcon size={24} /></Btn>
            <Btn label="AirPlay" onClick={() => { const el = video.current as (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void }) | null; if (el?.webkitShowPlaybackTargetPicker) el.webkitShowPlaybackTargetPicker(); else showHud("AirPlay no disponible"); }} className="h-10 w-10 shrink-0"><svg {...base(25)}><path d="M3 16V4h18v12M6 20l6-6 6 6Z" /></svg></Btn>
            <Btn label="Transmitir" onClick={() => { const remote = (video.current as (HTMLVideoElement & { remote?: { prompt: () => Promise<void> } }) | null)?.remote; if (remote) void remote.prompt().catch(() => showHud("Transmisión no disponible")); else showHud("Transmisión no disponible"); }} className="h-10 w-10 shrink-0"><svg {...base(25)}><path d="M3 8V4h18v16h-8M3 13a7 7 0 0 1 7 7M3 17a3 3 0 0 1 3 3M3 20h.01" /></svg></Btn>
            <Btn label="Ajustes" onClick={() => (panel ? closePanel() : openPanel("settings"))} className="h-10 w-10 shrink-0"><span className={`grid place-items-center ${panel === "settings" ? "anim-spin" : ""}`}><I.GearIcon size={22} /></span></Btn>
            <Btn label={immersive ? "Salir de pantalla completa" : "Pantalla completa"} onClick={() => void toggleFs()} className="h-10 w-10 shrink-0">{immersive ? <I.CollapseIcon size={22} /> : <I.ExpandIcon size={22} />}</Btn>
          </div>

          <div className={`vp-center-controls absolute left-1/2 top-1/2 flex h-fit w-fit -translate-x-1/2 -translate-y-1/2 items-center gap-8 transition-all duration-300 ease-out md:gap-24 ${visible ? "pointer-events-auto scale-100 opacity-100" : "scale-90 opacity-0"}`}>
            <Btn label="Retroceder 10 segundos" onClick={() => seek(-10)} className="h-16 w-16 drop-shadow-lg"><I.Seek dir={-1} size={48} /></Btn>
            {loading ? <div className="grid h-20 w-20 place-items-center md:h-24 md:w-24" role="status" aria-label="Cargando video"><div className="vp-loader" aria-hidden="true" /></div> : <Btn label={playing ? "Pausar" : "Reproducir"} onClick={toggle} className="vp-play-toggle h-20 w-20 drop-shadow-lg md:h-24 md:w-24">
              <span className="grid place-items-center">{playing ? <I.PauseIcon size={56} /> : <I.PlayIcon size={60} />}</span>
            </Btn>}
            <Btn label="Adelantar 10 segundos" onClick={() => seek(10)} className="h-16 w-16 drop-shadow-lg"><I.Seek dir={1} size={48} /></Btn>
          </div>

          <div className={`vp-controls-bottom absolute inset-x-0 bottom-0 px-3 pb-2 transition-all duration-300 ease-out md:px-6 md:pb-4 ${visible ? "pointer-events-auto translate-y-0" : "translate-y-6"}`} onPointerDown={(e) => e.stopPropagation()}>
            <div className="vp-timeline"><span>{fmt(displayTime)}</span><span>{fmt(dur)}</span></div>
            <div className="relative flex w-full items-center">
              <input aria-label="Progreso" type="range" min={0} max={dur || 0} step={0.1} value={displayTime}
                onPointerDown={(e) => { rangeDragging.current = true; previewScrub(time); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Canceled pointer. */ } }}
                onPointerUp={() => finishScrub(true)} onPointerCancel={() => finishScrub(false)}
                onLostPointerCapture={() => { if (rangeDragging.current) finishScrub(false); }}
                onChange={(e) => { const target = +e.target.value; previewScrub(target); if (!rangeDragging.current) finishScrub(true); }}
                style={{ ["--p" as string]: `${pct}%` }} className="range thin relative w-full" />
            </div>
            <div className="vp-bar">
              <button type="button" onClick={() => { setCropFill((v) => !v); showHud(cropFill ? "Ajustar a pantalla" : "Recortado"); }} aria-pressed={cropFill}><svg {...base(22)}><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /></svg><span>Recortar</span></button>
              <button type="button" onClick={() => openPanel("speed")}><svg {...base(22)}><path d="M4.5 18a9 9 0 1 1 15 0" /><path d="m12 14 3.5-4" /><circle cx="12" cy="14" r="1.2" /></svg><span>Velocidad ({speed}x)</span></button>
              {props.episodes?.length ? <Button variant="player" type="button" aria-label="Episodios" onClick={() => openPanel("chapters")}><svg {...base(22)}><rect x="3" y="9" width="14" height="11" rx="1.5" /><path d="M7 6h13v10M10 3h11v9" /></svg><span>Episodios</span></Button> : null}
              <button type="button" onClick={() => openPanel("subtitles")}><svg {...base(22)}><path d="M3 4h18v13H9l-4 3v-3H3Z" /><path d="M7 9h4M13 9h4M7 13h10" /></svg><span>Audio y subtítulos</span></button>
              {props.onNext ? <button type="button" onClick={() => props.onNext?.()}><svg {...base(22)}><path d="M5 4v16l12-8Z" /><path d="M20 4v16" /></svg><span>Sig. epi.</span></button> : null}
            </div>
          </div>
        </div>

        {panel && (
          <>
            <div className={`vp-panel-backdrop ${panelOut ? "anim-fade-out" : "anim-fade"} absolute inset-0 z-40 bg-background/60`} onPointerDown={(e) => e.stopPropagation()} onClick={closePanel} />
            <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Ajustes del reproductor" className={`vp-panel ${panel === "chapters" ? "vp-chapters-panel" : ""} ${panelOut ? "anim-sheet-out" : "anim-sheet"} absolute inset-x-0 bottom-0 z-50 max-h-[88%] overflow-y-auto rounded-t-[1.75rem] p-4 pb-6 backdrop-blur-xl md:inset-y-3 md:left-auto md:right-3 md:max-h-none md:w-[390px] md:rounded-3xl md:p-5`}
              onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
              <div className="vp-sheet-handle" aria-hidden="true" />
              <div key={panel} className={`${panel === "chapters" ? "vp-chapters-content" : ""} ${nav ? (panelDir === 1 ? "anim-push" : "anim-push-back") : ""}`}>
                {panel === "settings" && (<>
                  <Header t="Opciones de reproducción" close={closePanel} />
                  <SectionLabel>Reproducción</SectionLabel>
                  <div className="vp-settings-group">
                    <Row i={0} icon={<I.SubtitlesIcon size={21} />} label="Subtítulos" value={subLabel} onClick={() => openPanel("subtitles")} />
                    <Row i={1} icon={<I.FontIcon size={21} />} label="Estilo de subtítulos" value={`${font.label} · ${big ? "Grande" : "Mediano"}`} onClick={() => openPanel("font")} />
                    <Row i={2} icon={<I.QualityIcon size={21} />} label="Calidad de video" value={qualityLabel} onClick={() => openPanel("quality")} />
                    <Row i={3} icon={<I.SpeedIcon size={21} />} label="Velocidad" value={`${speed}×${speed === 1 ? " · Normal" : ""}`} onClick={() => openPanel("speed")} />
                    {props.episodes?.length ? <Row i={5} icon={<I.ChaptersIcon size={21} />} label="Capítulos" value={`${props.episode ?? 1} / ${props.episodes.length}`} onClick={() => openPanel("chapters")} /> : null}
                    <Row i={4} icon={<I.ServerIcon size={21} />} label="Servidor" value={curServer} onClick={() => openPanel("server")} />
                  </div>
                  <SectionLabel>Automatización</SectionLabel>
                  <div className="vp-settings-group">
                    <SwitchRow icon={<I.NextIcon size={20} />} label="Siguiente episodio" description="Reproducir automáticamente al terminar" checked={prefs.autoNext} onChange={() => setPref("autoNext", !prefs.autoNext)} />
                    <SwitchRow icon={<I.SkipIntroIcon size={21} />} label="Saltar introducción" description="Omitir la intro cuando esté disponible" checked={prefs.autoSkip} onChange={() => setPref("autoSkip", !prefs.autoSkip)} />
                  </div>
                </>)}
                {panel === "subtitles" && (<>
                  <Header t="Subtítulos" subtitle={source?.burned ? "Integrados en el video" : "Elige el idioma de los subtítulos"} back={() => openPanel("settings", -1)} close={closePanel} />
                  {source?.burned ? <Option label="Español" description="Integrados en el video" icon={<I.SubtitlesIcon size={21} />} active onClick={() => {}} /> : (<>
                    <Option label="Desactivados" description="Ver sin subtítulos" icon={<I.CloseIcon size={19} />} active={subIdx < 0} onClick={() => setSubIdx(-1)} i={0} />
                    {subs.map((s, j) => <Option key={s.src} label={s.label} description="Subtítulos en español" icon={<I.SubtitlesIcon size={21} />} active={subIdx === j} onClick={() => setSubIdx(j)} i={j + 1} />)}
                    {!subs.length && <p className="rounded-2xl bg-foreground/5 p-4 text-sm leading-6 text-muted-foreground">Este servidor no incluye subtítulos separados. Puedes probar otro servidor desde Ajustes.</p>}
                  </>)}
                </>)}
                {panel === "font" && (<>
                  <Header t="Estilo de subtítulos" subtitle="Los cambios se ven al instante" back={() => openPanel("settings", -1)} close={closePanel} />
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    {([["md", "Mediano"], ["lg", "Grande"]] as const).map(([id, l]) => (
                      <Button variant="player" type="button" aria-pressed={(id === "lg") === big} key={id} onClick={() => setPref("subSize", id as never)} className={`vp-choice press rounded-full text-[15px] font-semibold ${(id === "lg") === big ? "is-active bg-foreground text-background" : "bg-foreground/5 text-foreground"}`}>{l}</Button>))}
                  </div>
                  <div className="mb-4 grid h-24 place-items-center overflow-hidden rounded-2xl bg-secondary px-3">
                    <span className={`rounded-lg px-3 py-1 text-center ${big ? "text-lg" : "text-sm"}`} style={subStyle}>Así se verán tus subtítulos</span>
                  </div>
                  <StyleGroup title="Sombra" value={prefs.subShadow} onPick={(v) => setPref("subShadow", v as never)} items={[["none", "Sin sombra"], ["soft", "Sutil"], ["strong", "Intensa"], ["outline", "Contorno"], ["glow", "Brillo"], ["raised", "Relieve"]]} />
                  <StyleGroup title="Fondo" value={prefs.subBox} onPick={(v) => setPref("subBox", v as never)} items={[["none", "Transparente"], ["soft", "Suave"], ["blur", "Cristal"], ["solid", "Sólido"]]} />
                  <StyleGroup title="Color" value={prefs.subHue || prefs.subColor} onPick={(v) => { if (v in SUB_COLORS) { setPref("subColor", v as never); setPref("subHue", ""); } else setPref("subHue", v); }} items={[["white", "Blanco"], ["yellow", "Amarillo"], ["cyan", "Cian"], ["lime", "Lima"], ["#FF9FCB", "Rosa"], ["#FFB347", "Naranja"], ["#C7B8FF", "Lavanda"], ["#F5E6C8", "Crema"]]} />
                  <div className="vp-quick-card mb-4">
                    <div className="mb-1 flex items-center justify-between text-sm font-semibold text-foreground"><span>Tamaño preciso</span><span className="vp-value-pill">{Math.round(prefs.subScale * 100)}%</span></div>
                    <input type="range" min={0.8} max={1.6} step={0.05} value={prefs.subScale} onChange={(e) => setPref("subScale", Number(e.target.value))} className="range w-full" style={{ ["--p" as string]: `${((prefs.subScale - 0.8) / 0.8) * 100}%` }} aria-label="Tamaño de subtítulos" />
                  </div>
                  <StyleGroup title="Grosor" value={prefs.subWeight} onPick={(v) => setPref("subWeight", v as never)} items={[["500", "Normal"], ["700", "Negrita"], ["900", "Extra"]]} />
                  <StyleGroup title="Posición" value={prefs.subPos} onPick={(v) => setPref("subPos", v as never)} items={[["low", "Abajo"], ["high", "Más arriba"]]} />
                  <StyleGroup title="Mayúsculas" value={prefs.subCaps ? "on" : "off"} onPick={(v) => setPref("subCaps", v === "on")} items={[["off", "Normal"], ["on", "MAYÚSCULAS"]]} />
                  <Button variant="player" type="button" onClick={() => { setPref("subScale", 1); setPref("subWeight", "700"); setPref("subHue", ""); setPref("subCaps", false); setPref("subColor", "white"); setPref("subShadow", "soft"); setPref("subBox", "none"); setPref("subPos", "low"); }} className="press mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground/10 text-sm font-semibold text-foreground"><I.ResetIcon size={18} />Restablecer estilo</Button>
                  <SectionLabel>Fuente</SectionLabel>
                  {SUB_FONTS.map((f, j) => <Option key={f.id} label={f.label} active={prefs.subFont === f.id} onClick={() => setPref("subFont", f.id as never)} i={j} style={{ fontFamily: f.css }} />)}
                </>)}
                {panel === "quality" && (<>
                  <Header t="Calidad de video" subtitle="Resolución de reproducción" back={() => openPanel("settings", -1)} close={closePanel} />
                  <Option label="Automática" description="Se adapta a tu conexión" icon={<I.AutoIcon size={21} />} active={level < 0} onClick={() => pickLevel(-1)} i={0} />
                  {levels.map((l, j) => <Option key={l.id} label={l.label} description="Resolución fija" icon={<I.QualityIcon size={21} />} active={level === l.id} onClick={() => pickLevel(l.id)} i={j + 1} />)}
                  {!levels.length && <p className="mt-3 rounded-2xl bg-foreground/5 p-4 text-sm leading-6 text-muted-foreground">Este servidor entrega una sola calidad. La reproducción seguirá funcionando con la mejor versión disponible.</p>}
                </>)}
                {panel === "speed" && (<>
                  <Header t="Velocidad" subtitle={`Reproduciendo a ${speed}×`} back={() => openPanel("settings", -1)} close={closePanel} />
                  <div className="vp-speed-grid">
                    {SPEEDS.map((s) => <Button variant="player" type="button" aria-pressed={speed === s} key={s} onClick={() => setSpeed(s)} className={`vp-speed-option press ${speed === s ? "is-active" : ""}`}>{s === 1 ? "Normal" : `${s}×`}</Button>)}
                  </div>
                  <p className="mt-4 px-2 text-center text-xs leading-5 text-muted-foreground">También puedes mantener presionado el video para reproducir temporalmente a 2×.</p>
                </>)}
                {panel === "chapters" && (<>
                  <Header t={props.seriesTitle || "Episodios"} close={closePanel} />
                  <div className="vp-chapters">{[...(props.episodes ?? [])].sort((a, b) => a.number - b.number).map((ep) => {
                    const active = ep.number === props.episode;
                    const image = ep.image || props.poster;
                    const description = (ep.description || ep.synopsis)?.replace(/<[^>]*>/g, "").trim();
                    const minutes = ep.duration && ep.duration > 0 ? ep.duration : active && Number.isFinite(dur) && dur > 0 ? Math.round(dur / 60) : null;
                    const language = [ep.hasSub && "Sub", ep.hasDub && "Dob"].filter(Boolean).join(" · ");
                    return <div className="vp-chapter-entry" key={ep.number}>
                      <Button variant="player" className="vp-chapter" aria-current={active ? "true" : undefined} aria-label={`Capítulo ${ep.number}`} onClick={() => { if (!active) props.onEpisode?.(ep.number); closePanel(); }}>
                        <span className="vp-chapter-art">
                          {image && <img src={image} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />}
                          {!active && <span className="vp-chapter-play" aria-hidden="true"><I.PlayIcon size={22} /></span>}
                        </span>
                        <span className="vp-chapter-info"><strong>{ep.number}. {ep.title || `Episodio ${ep.number}`}</strong><small>{[minutes ? `${minutes} min` : null, language || null, active ? "Viendo" : null].filter(Boolean).join(" · ")}</small></span>
                        <I.PlayIcon size={20} />
                      </Button>
                      {description && <p className="vp-chapter-description">{description}</p>}
                    </div>;
                  })}</div>
                </>)}
                {panel === "server" && (<>
                  <Header t="Servidor" subtitle={props.autoServer ? "Selección automática activada" : "Tu servidor permanece seleccionado"} back={() => openPanel("settings", -1)} close={closePanel} />
                  <Option label="Automático" description="Cambia de servidor solo si es necesario" icon={<I.AutoIcon size={21} />} active={!!props.autoServer} onClick={() => props.onPickServer("auto")} i={0} />
                  <SectionLabel>Disponibles</SectionLabel>
                  {servers.map((s, j) => (
                    <Option key={s.id} label={s.label} description={s.pending ? "Buscando este episodio…" : s.lang === "dub" ? "Audio latino" : "Subtitulado"} icon={<I.ServerIcon size={21} />} active={s.id === (props.selectedServer || source?.id)}
                      onClick={() => props.onPickServer(s.id)} i={j} />))}
                </>)}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const SUB_COLORS = { white: "#ffffff", yellow: "#FFE600", cyan: "#7FE7FF", lime: "#B6FF5C" } as const;
const SUB_SHADOWS = { none: "none", soft: "0 1px 3px rgba(0,0,0,.85)", strong: "0 2px 6px #000,0 0 10px rgba(0,0,0,.9)", glow: "0 0 6px rgba(0,0,0,.95),0 0 14px rgba(0,0,0,.7)", raised: "1px 1px 0 #000,2px 2px 0 #000,3px 3px 2px rgba(0,0,0,.6)", outline: "-1.5px -1.5px 0 #000,1.5px -1.5px 0 #000,-1.5px 1.5px 0 #000,1.5px 1.5px 0 #000,0 0 3px #000" } as const;
const SUB_BOXES = { none: "transparent", soft: "rgba(0,0,0,.55)", blur: "rgba(20,20,24,.45)", solid: "rgba(0,0,0,.92)" } as const;
function subtitleStyle(p: { subColor: string; subShadow: string; subBox: string; subScale: number; subWeight: string; subHue: string; subCaps: boolean }, fontFamily: string): CSSProperties {
  return {
    fontFamily,
    zoom: p.subScale || 1,
    fontWeight: Number(p.subWeight) || 700,
    textTransform: p.subCaps ? "uppercase" : undefined,
    letterSpacing: p.subCaps ? ".03em" : undefined,
    backdropFilter: p.subBox === "blur" ? "blur(10px)" : undefined,
    WebkitBackdropFilter: p.subBox === "blur" ? "blur(10px)" : undefined,
    color: p.subHue || (SUB_COLORS[p.subColor as keyof typeof SUB_COLORS] ?? SUB_COLORS.white),
    textShadow: SUB_SHADOWS[p.subShadow as keyof typeof SUB_SHADOWS] ?? SUB_SHADOWS.soft,
    background: SUB_BOXES[p.subBox as keyof typeof SUB_BOXES] ?? "transparent",
  };
}
function StyleGroup({ title, value, items, onPick }: { title: string; value: string; items: [string, string][]; onPick: (v: string) => void }) {
  return (
    <div className="mb-4">
      <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(([id, l]) => (
          <Button variant="player" type="button" aria-pressed={value === id} key={id} onClick={() => onPick(id)} className={`vp-choice press rounded-full text-sm font-semibold ${value === id ? "is-active bg-foreground text-background" : "bg-foreground/5 text-foreground"}`}>{l}</Button>))}
      </div>
    </div>
  );
}
function Header({ t, subtitle, back, close }: { t: string; subtitle?: string; back?: () => void; close: () => void }) {
  return (
    <div className="vp-panel-header flex items-center gap-2">
      {back && <Button variant="player" type="button" aria-label="Atrás" onClick={back} className="press -ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground hover:bg-foreground/10"><I.ChevronLeftIcon size={22} /></Button>}
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[1.25rem] font-bold tracking-tight text-foreground">{t}</h3>
        {subtitle && <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">{subtitle}</p>}
      </div>
      <Button variant="player" type="button" aria-label="Cerrar" onClick={close} className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-foreground/10 text-foreground"><I.CloseIcon size={17} /></Button>
    </div>
  );
}
function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="vp-section-label">{children}</p>;
}
function Row({ icon, label, value, onClick, i = 0 }: { icon: ReactNode; label: string; value?: string; onClick: () => void; i?: number }) {
  return (
    <Button variant="player" type="button" onClick={onClick} style={{ ["--i" as string]: String(i) }} className="vp-row press anim-rise flex w-full items-center gap-3 text-left text-foreground">
      <span className="min-w-0 flex-1 truncate text-[16px] font-normal">{label}</span>
      {value && <span className="max-w-[45%] truncate text-[13px] text-muted-foreground">{value}</span>}
      <I.ChevronRightIcon size={17} className="shrink-0 text-muted-foreground" />
    </Button>
  );
}
function Option({ label, description, icon, active, onClick, i = 0, style }: { label: string; description?: string; icon?: ReactNode; active: boolean; onClick: () => void; i?: number; style?: CSSProperties }) {
  return (
    <Button variant="player" type="button" aria-pressed={active} onClick={onClick} style={{ ...style, ["--i" as string]: String(i) }} className={`vp-option press anim-rise flex w-full items-center text-left text-foreground ${active ? "is-active" : ""}`}>
      <span className="vp-radio" data-on={active} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-normal">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] text-muted-foreground">{description}</span>}
      </span>
    </Button>
  );
}
function SwitchRow({ icon, label, description, checked, onChange }: { icon: ReactNode; label: string; description: string; checked: boolean; onChange: () => void }) {
  return (
    <Button variant="player" type="button" role="switch" aria-checked={checked} onClick={onChange} className="vp-switch-row press">
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-normal">{label}</span><span className="mt-0.5 block text-[13px] text-muted-foreground">{description}</span></span>
      <span className="vp-switch" data-on={checked} aria-hidden="true" />
    </Button>
  );
}
function QuickSlider({ icon, label, value, display, min, max, step, onChange, onIconClick }: { icon: ReactNode; label: string; value: number; display: string; min: number; max: number; step: number; onChange: (value: number) => void; onIconClick?: () => void }) {
  return (
    <div className="vp-quick-card">
      <div className="flex items-center gap-3">
        <Button variant="player" type="button" aria-label={label} onClick={onIconClick} className="vp-icon-tile press">{icon}</Button>
        <span className="flex-1 text-sm font-semibold text-foreground">{label}</span>
        <span className="vp-value-pill">{display}</span>
      </div>
      <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ ["--p" as string]: `${((value - min) / (max - min)) * 100}%` }} className="range mt-2 w-full" />
    </div>
  );
}
function LabelBtn({ label, children, onClick, disabled, hideText, active, className = "" }: { className?: string; label: string; children: ReactNode; onClick: () => void; disabled?: boolean; hideText?: boolean; active?: boolean }) {
  return (
    <Button variant="player" type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className={`press flex h-10 items-center gap-2 rounded-full px-1.5 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-accent [&_svg]:size-auto md:text-base ${className} ${active ? "bg-accent" : ""} ${disabled ? "opacity-40" : ""}`}>
      {children}{!hideText && <span className="hidden sm:inline">{label}</span>}
    </Button>
  );
}
