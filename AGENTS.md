<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep the four primary video-app destinations as separate TanStack routes inside a shared persistent mobile shell, so navigation stays type-safe and consistent.
- Admin features use an email+password sign-in issuing a signed token (no user accounts) verified inside every admin server function, because the app has a single operator.
- Sync merges discovered content and never deletes rows, so a failed or partial scrape cannot wipe the catalog.
- Episodes play only inside the in-app player route (/ver/$id) using stored playback URLs; original source pages are never linked to users, because sources exist only for scraping.
- All JIMOV API calls go through src/lib/api/providers.ts with providers read from the api_providers table, so endpoints are admin-configurable and logged in api_logs.
- Settings profile banner media uses imported Lovable Assets pointers separately from avatar media, so changing the banner preserves the developer identity.
- Developer media resolves against the published asset origin with MP4 first and poster fallback, so external hosts can reuse the same stored assets.
- Confirmed release metadata and per-series scan leases, retry state and execution history live in persistent Cloud tables; bounded authenticated scheduled callbacks use the host request lifetime, so overlapping requests cannot scan the same series.
- Analist reads catalog episode counts and verified release metadata through guarded server functions; automatic release scans use stable stagger offsets and a persistent global lease, so series never all launch simultaneously and unknown schedules stay unconfirmed.
- Episode merge reuses both stable keys and season/episode identity, so changed source slugs cannot duplicate numbered chapters.
- AnimeX catalog queries are persisted to localStorage (never stream links, which carry expiring tokens) and prefetched with cover preloading after hydration in src/lib/animex-warmup.ts, so returning users see posters instantly without hydration mismatches.
- The web player iframe loads the API's default embed immediately instead of waiting for the server list, because the AnimeX stream lookup takes several seconds.
- Playback menus exclude retired providers using a shared identity guard; remembered provider identities restore after hydration, never storing expiring stream URLs, so chapter changes reuse the last server safely.
- Manual playback choices remain locked while loading; confirmed failures return to automatic selection at the same timestamp, so an unavailable choice cannot block playback.
- Query backup providers only after AnimeX confirms it has no playable source, and cache resolved AnimeX chapters briefly in server memory; a slow default must never be replaced by an unreliable backup, and a playing source stays stable.
- Episode presentation and local personal reactions live in EpisodeDetails; show only supplied metadata and disable unsupported downloads to avoid invented ratings, totals or offline availability.
- Keep Nitro platform auto-detection and use an explicit Vercel build command outside Lovable; this preserves both deployment targets without static-only rewrites that break server functions.
- Apply top safe-area spacing inside the player only in immersive fullscreen; the normal page already handles it, so controls must not double-count the iPhone inset.
- Player scrubbing previews a target while dragging and seeks only on pointer release; shared timing and seek calculations live in player-controls so gesture rules are testable without media decoding.
- Player controls stay visible for the same 3 seconds in portrait and landscape, a light tap hides them immediately during playback, and compatibility mouse events after a touch must not re-show them.
- Player speed changes use shared pitch-preserving helpers without pause, seek or reload; temporary x2 uses a cancellable bounded transition and clears competing tap timers, so quick release restores the selected rate safely.
- Media signing caches only resolved CryptoKeys, never pending promises; independent request lifetimes must not share asynchronous work. Keep TLS validation enabled and fall back from unavailable media hosts.
- Mobile portrait fullscreen requests show a dismissible rotation hint; landscape uses CSS immersion without orientation locking, and exiting suppresses immersion until the next rotation, so iOS retains custom controls and navigation.

- Landscape and desktop share a compact side rail with an accessible expanded menu; immersive playback hides shell navigation so controls never overlap the video.
- Chapter selection lives inside the player overlay and uses the existing episode navigation callback so fullscreen continuity is preserved.
- Catalog imagery uses a generated identity/URL manifest and a build-only static-image synchronizer; never import its filesystem or image-processing dependencies into app/server modules, because deployed files are immutable and new images must be included in the next deployment.
- Render the browser-cached home catalog behind ClientOnly with its existing skeleton, so persisted-query warmup cannot race delayed route hydration on repeat visits.
- Ultra Smooth enhances controls only, never global image opacity or page-section transforms, so artwork remains visible and fixed playback overlays retain viewport positioning.
- Title-based playback providers share Unicode-aware alias matching with sequel guards and bounded two-request search batches; cache only confirmed identities by AniList ID, so translated titles work without selecting another season or retaining temporary misses. ID-based providers retain their authoritative ID lookup.
- Use the shared waterfall for automatic provider priority and subtitle preference; preserve working sources until failure, so late responses never interrupt playback. AniFlow subtitles remain inlined because its subtitle hosts reject browser origins.

- Scope intro CSS/keyframes to the splash; finish automatically and restore session state after hydration to avoid blocking navigation.
- Keep playback recovery timing and one-shot failures shared, so stale events cannot reject replacement sources.
