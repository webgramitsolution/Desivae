# Desivae

Online store for desivae.com: temple prasad, mithai, gifts and devotional essentials, shipped from India to the USA, UK, Canada and Australia.

Built with Vite, React, TypeScript, Tailwind CSS and shadcn/ui. Data, logins and images come from the Supabase backend set in `.env`.

## Run locally

Needs Node.js 18 or newer.

```sh
npm install
npm run dev      # http://localhost:8080
```

## Build for hosting

```sh
npm run build    # output in dist/
```

## Live site (VPS)

desivae.com runs on the Hostinger VPS from `docker-compose.yml` (Docker Manager project `desivae`). The `builder` container checks GitHub `main` every minute and rebuilds on a new commit, so **pushing to `main` deploys**. Caddy serves the build with automatic HTTPS.

On shared hosting instead: upload everything inside `dist/` to `public_html`, including `dist/.htaccess` (keeps refreshes on routes like `/admin` working).

## Logo and app icons

Replace `public/cdn/desivae-logo-transparent.png` (and optionally `public/cdn/desivae-mark.png`, the small mark used for favicons), then run `npm run icons`. It rebuilds the favicons, PWA/app icons, iOS splash screens and `og-image.jpg`. Bump the `?v=` numbers in `index.html` and `public/manifest.webmanifest` so browsers fetch the new files.

## Tests

```sh
npx vitest run
npx tsc --noEmit -p tsconfig.json
```
