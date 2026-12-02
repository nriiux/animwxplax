# Physical anime imagery

Run `bun scripts/sync-anime-images.mjs` to update images without building the app. The Vite build-only plugin runs the same synchronizer automatically before deployment, including builds on Vercel.

- Files live in `public/anime/<anime-id>/cover-<hash>.webp` and `banner-<hash>.webp` and are committed with the project.
- `src/assets/anime-images.json` maps anime identities and original URLs to these physical files. Existing downloads are detected before any image request.
- Covers are WebP quality 90, never upscaled; banners retain up to 1920 pixels and covers up to 1200 pixels.
- The synchronizer reads all registered `contents` in batches using the public catalog permissions, plus home lists, latest episodes and the weekly schedule. Public backend configuration is loaded from Vite's environment at build time. A deployment outside Lovable must supply that existing configuration through its environment.
- The current registered database catalog is empty. The initial download includes the 135 distinct anime exposed on the app's home and schedule, not the entire remotely searchable AnimeX universe.
- New anime are added automatically on the next build. A running serverless deployment cannot write permanent files into its own published bundle; publish again to include new images. Before then, newly discovered anime retain their remote image fallback rather than showing a broken local URL.
- If AniList has no wide banner, use the best available cover. Do not fabricate a banner or embed the reference screenshot as artwork. Per-title illustrated logos are not supplied by AniList; the home uses real title text, not fabricated logo assets.
- Partial source failures preserve prior files and mappings. Image-processing dependencies are build tooling only and must never enter the Worker bundle.