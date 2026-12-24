# Contributing

Rules for how changes are made (branches, pull requests, versions, when to ask) are in
[AGENTS.md](AGENTS.md). This page covers setup and deploy.

## Setup

Node 26.15.1 (see `.nvmrc`; patched LTS lines 22.24+, 24.24+, or 26.15.1+ also satisfy `engines`).

```sh
npm ci
npm run dev          # site on http://localhost:5173
npm run dev:worker   # optional: the API Worker on :8787 (Vite proxies /api to it)
```

## Commands

| Command               | What it does                                                                          |
| --------------------- | ------------------------------------------------------------------------------------- |
| `npm run verify`      | Lint (Biome), types, translation check, unit tests, build, bundle budget. Same as CI. |
| `npx playwright test` | Browser tests on the built site. Run `npm run build` first.                           |
| `npm run format`      | Fix formatting and safe lint issues.                                                  |
| `npm test`            | Unit tests only.                                                                      |

On a machine with Chromium already installed, `PW_CHROMIUM=/path/to/chromium npx playwright test`
skips `npx playwright install`.

## Deploy

CI deploys `main` to Cloudflare Workers after `Verify` passes. It needs two repository secrets
(GitHub → Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN`: a token made from the "Edit Cloudflare Workers" template, limited to
  the account that hosts the site.
- `CLOUDFLARE_ACCOUNT_ID`: shown on the Workers & Pages overview page.

The site's domain is attached to the Worker in the Cloudflare dashboard
(Workers & Pages → small-web-tools → Settings → Domains & Routes).
