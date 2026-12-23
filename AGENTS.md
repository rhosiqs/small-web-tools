# Rules for AI agents

Small Web Tools is a set of browser tools. The owner, Terry, gives instructions in conversation,
does no Git or GitHub steps, and leaves technical decisions to the agent. This file is the only
place these rules live; other documents link here.

## Workflow

1. Start every feature or fix on its own branch from `main`.
2. Open a pull request into `main`. Merge only when the required `Verify` check is green
   (GitHub enforces this). Use squash merge and delete the branch.
3. A pull request that changes anything visible includes desktop and phone screenshots, in both
   languages when text changed.
4. Merging to `main` deploys the live site, so `main` must always be releasable.
5. Record decisions and their reasons in the pull request description.

## Versioning

- Semantic Versioning, tags `vMAJOR.MINOR.PATCH` on `main` only. v1.0.0 is the rebuild.
- MINOR when a feature ships or behaviour changes noticeably; PATCH for fixes; MAJOR only when
  Terry asks. Tag the merge commit after each merge that warrants a release. The build reads the
  version with `git describe`, and pushing the tag redeploys,
  so the footer shows the released version.
- A pull request that people using the site would notice adds one file, `changelog/<slug>.json`:
  `{ "en": "…", "zh-TW": "…" }`. The Changelog page lists it under the first tag that contains it, so no
  version number is needed. A release without such a file shows its commit titles, in English only.

## Stop and ask Terry only for

- Secrets, Cloudflare settings or GitHub settings that need Terry's account.
- Removing a tool or a public URL people may rely on.
- Changing what data leaves the browser, or anything else in the privacy promise.

Everything else: decide, explain in the pull request.

## Product rules

- Process in the browser whenever the browser can. Use the Worker only when it cannot
  (cross-origin fetches, providers that need a proxy). Every server or third-party data flow
  asks first (per tool, `useServerConsent`) and is listed on the Privacy page, in
  `PRIVACY.md` / `PRIVACY.zh-TW.md`, and in the CSP in `public/_headers`.
- Design: dense and aligned. No descriptions under tool names, no hero text, equal grids with no
  ragged rows, minimal scrolling (input and result in the first screen at 1440 × 900). The
  Codon Table keeps its original table layout; only colours and fonts may change.
- Every visible string, label and error goes through i18n, in English and Traditional Chinese
  (full-width punctuation). `npm run check:i18n` enforces this.
- Accessibility: WCAG 2.2 AA in both themes; the browser tests run axe on every page.

## Language

- English first. Code, comments, commit messages and everything written for agents are English.
- Chinese companions exist only for README, PRIVACY and TERMS.
- The agent owns README.md and README.zh-TW.md: keep the header (language switch, links,
  shields.io badges pointing at `main`) and a short body.

## Before you push

```sh
npm run verify          # lint, types, translations, unit tests, build, bundle budget
npx playwright test     # browser tests on the production build with production headers
```

Then check the change in a real browser at desktop and phone widths, light and dark.

## Where things are

See [ARCHITECTURE.md](ARCHITECTURE.md). Step-by-step guides for common jobs are in
`.claude/skills/` (adding a tool, fixing a bug).
