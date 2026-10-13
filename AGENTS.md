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
- Servidor 3 always plays in the native AniVell player (never swaps to an embed iframe): it resolves stored embed URLs to direct media (src/lib/server3.server.ts), Referer-locked or non-standard-port hosts (e.g. MP4Upload) go through the signed pass-through route (/api/public/s3), and on media errors it tries the next candidate then re-resolves fresh links; there is no time-based stall guard because iOS doesn't preload video before the user presses play.
