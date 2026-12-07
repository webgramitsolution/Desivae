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

Upload everything inside `dist/` to the web root (for Hostinger: `public_html`). `dist/.htaccess` must be uploaded too so page refreshes on routes like `/admin` keep working.

## Tests

```sh
npx vitest run
npx tsc --noEmit -p tsconfig.json
```
