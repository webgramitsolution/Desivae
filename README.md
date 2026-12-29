# Desivae

Online store for desivae.com: temple prasad, mithai, gifts and devotional essentials, shipped from India to the USA, UK, Canada and Australia.

Built with Vite, React, TypeScript, Tailwind CSS and shadcn/ui. Data, logins, images and server functions come from our own backend at https://api.desivae.com (self-hosted Supabase on the VPS), set in `.env`.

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

## Backend and database (VPS)

Docker Manager project `backend` runs `deploy/backend.yml`: Postgres, auth, REST API, file storage and the edge functions in `supabase/functions/`. Secrets (database password, JWT secret, service key, `ADMIN_EMAIL`) live only in the project's environment on the VPS, never in git.

- **Database changes:** add a new numbered file to `supabase/vps-migrations/` (e.g. `002_add_x.sql`) and push to `main`. It is applied once, within about two minutes. Never edit a file that has already been applied.
- **Admins:** emails listed in `ADMIN_EMAIL` (comma-separated) become admin when they sign up, or within a minute if they already have an account. Admins can also grant roles under Admin > Roles.
- **Order e-mails** (customer: confirmed, cancelled, delivered; store: new and cancelled orders, sent to the `SMTP_USER` mailbox): set `SMTP_USER` and `SMTP_PASS` in the `backend` project's environment (never in the repo's `.env`, which is public). `SMTP_HOST` defaults to `smtp.hostinger.com`, port 465.
- **Images** uploaded in the admin are stored on the VPS (`product-images` bucket).
- **Not set up yet:** live updates (Realtime: chat and order lists refresh on reload), Stripe keys and Ekart courier keys.

## Logo and app icons

Replace `public/cdn/desivae-logo-transparent.png` (and optionally `public/cdn/desivae-mark.png`, the small mark used for favicons), then run `npm run icons`. It rebuilds the favicons, PWA/app icons, iOS splash screens and `og-image.jpg`. Bump the `?v=` numbers in `index.html` and `public/manifest.webmanifest` so browsers fetch the new files.

## Tests

```sh
npx vitest run
npx tsc --noEmit -p tsconfig.json
```
