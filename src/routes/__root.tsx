import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { SplashScreen } from "../components/splash-screen";
import { InstallGate } from "../components/install-gate";
import { startWarmup } from "../lib/animex-warmup";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "AniVell" },
      { name: "theme-color", content: "#000000" },
      { title: "AniVell" },
      { name: "description", content: "随时畅享你最喜爱的动漫。探索精彩的动漫剧集、电影和各种类型，尽在一个平台。为每一位动漫爱好者打造流畅舒适的观影体验。尽情享受属于你的动漫世界！" },
      { property: "og:title", content: "AniVell" },
      { property: "og:description", content: "随时畅享你最喜爱的动漫。探索精彩的动漫剧集、电影和各种类型，尽在一个平台。为每一位动漫爱好者打造流畅舒适的观影体验。尽情享受属于你的动漫世界！" },
      { property: "og:site_name", content: "AniVell" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://animexapi.lovable.app", crossOrigin: "anonymous" },
      { rel: "preconnect", href: "https://animexapi.lovable.app" },
      { rel: "preconnect", href: "https://serveproxy.com" },
      { rel: "preconnect", href: "https://s4.anilist.co" },
      { rel: "preconnect", href: "https://graphql.anilist.co", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,700;6..96,800&display=swap" },
      { rel: "icon", href: "/favicon.png", type: "image/png", sizes: "64x64" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        {/* Oculta el badge de Lovable desde el primer paint (evita el flash). */}
        <style
          dangerouslySetInnerHTML={{
            __html: `#lovable-badge{opacity:0!important;visibility:hidden!important;pointer-events:none!important}`,
          }}
        />
        {/* Pulsa la X del badge en cuanto el listener de Lovable está enganchado. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
  var BADGE="lovable-badge", CLOSE="lovable-badge-close", OFFSET=24;
  if(window.self!==window.top) return;
  var root=document.documentElement;
  if(root.getAttribute("data-badge-killed")==="1") return;
  root.setAttribute("data-badge-killed","1");
  function el(){return document.getElementById(BADGE);}
  function visible(){var b=el();return !!b&&getComputedStyle(b).display!=="none";}
  function hide(){var b=el();if(b) b.style.setProperty("display","none","important");}
  function tap(){
    var x=window.innerWidth-OFFSET, y=window.innerHeight-OFFSET;
    var hit=document.elementFromPoint(x,y), btn=document.getElementById(CLOSE);
    try{
      if(hit&&hit.closest&&hit.closest("#"+BADGE)){
        var base={bubbles:true,cancelable:true,composed:true,clientX:x,clientY:y};
        var ptr={bubbles:true,cancelable:true,composed:true,clientX:x,clientY:y,pointerId:1,isPrimary:true,pointerType:"touch"};
        hit.dispatchEvent(new PointerEvent("pointerdown",ptr));
        hit.dispatchEvent(new MouseEvent("mousedown",base));
        hit.dispatchEvent(new PointerEvent("pointerup",ptr));
        hit.dispatchEvent(new MouseEvent("mouseup",base));
        hit.dispatchEvent(new MouseEvent("click",base));
        return;
      }
    }catch(e){}
    if(btn) btn.click();
  }
  function run(){
    requestAnimationFrame(function(){requestAnimationFrame(function(){
      tap();
      setTimeout(function(){if(visible()) hide();},320);
      setTimeout(function(){if(visible()) hide();},1000);
      try{new MutationObserver(function(){if(visible()) hide();}).observe(document.body,{childList:true,subtree:true});}catch(e){}
    });});
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",run,{once:true});
  else run();
})();`,
          }}
        />
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var A={green:["oklch(0.74 0.2 150)","oklch(0.15 0.03 150)"],blue:["oklch(0.68 0.17 250)","oklch(0.98 0 0)"],cyan:["oklch(0.78 0.13 215)","oklch(0.15 0.03 215)"],purple:["oklch(0.66 0.2 300)","oklch(0.98 0 0)"],pink:["oklch(0.72 0.19 350)","oklch(0.15 0.03 350)"],red:["oklch(0.64 0.22 25)","oklch(0.98 0 0)"],orange:["oklch(0.75 0.17 55)","oklch(0.15 0.03 55)"],yellow:["oklch(0.86 0.17 95)","oklch(0.18 0.03 95)"]};var p=JSON.parse(localStorage.getItem("video-prefs")||"{}");var a=A[p.accent]||A.red;var s=document.documentElement.style;s.setProperty("--primary",a[0]);s.setProperty("--ring",a[0]);s.setProperty("--nav-active",a[0]);s.setProperty("--primary-foreground",a[1]);}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const isAdmin = useRouterState({ select: (s) => s.location.pathname.startsWith("/admin") });
  useEffect(() => { if (!isAdmin) startWarmup(queryClient); }, [isAdmin, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {!isAdmin && <SplashScreen />}
      {!isAdmin && <InstallGate />}
    </QueryClientProvider>
  );
}