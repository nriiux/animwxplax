# Deploying AniVell on Vercel

Import the repository into Vercel. The committed vercel.json uses Bun and `build:vercel`, selecting Nitro's Vercel serverless output. Keep the output-directory override empty: Nitro emits `.vercel/output`, including server functions and `/api/public/*` routes. Do not configure static SPA rewrites; they would break playback and signed media requests.

## Configuration

Copy the app's existing public configuration into Vercel environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SUPABASE_PROJECT_ID`. Add the corresponding server variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. These identify the existing Lovable Cloud backend; do not create a replacement database.

Create a private `ADMIN_SESSION_SECRET` in Vercel (at least 32 random bytes). The media proxy needs it to sign playback URLs; every Vercel instance must share the same secret. Never use a VITE_ name for this secret. Set existing admin credentials and optional push keys in Vercel if those features are needed; do not commit their values.

Lovable-managed privileged credentials are not exportable. Catalog playback can use public reads, but administrative mutations and scheduled scans require separately configured backend access; a Vercel deployment must not claim these work without that access. Publishing through Lovable retains its existing credentials and is unchanged.

## Included files and verification

The image synchronizer remains build-only. Physical artwork in public/anime is shipped with the deployment; server requests never need filesystem writes or sharp. Lovable media pointers resolve through the published asset origin.

After deployment, verify a direct episode URL on refresh, provider searches, signed MP4/HLS playback and seeking. Verify admin operations and scheduled callbacks separately. External providers may block hosting IPs, return errors, or omit episodes; no deploy setting guarantees their availability or zero latency. This configuration has not been tested against an actual Vercel deployment from this sandbox.
