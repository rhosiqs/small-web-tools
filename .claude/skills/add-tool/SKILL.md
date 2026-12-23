---

name: add-tool
description: "Add, rename or remove a tool in small-web-tools: registry entry, route, strings in both languages, icon, README, privacy and tests. Use whenever a task adds a new tool page, removes one, or changes a tool's URL."
---

# Adding a tool

1. **Registry.** Add one entry to `TOOLS` in `src/tools/registry.ts` (id, path, category, icon,
   runs). Its position is its place on the home grid, grouped by category.
2. **Name and search words.** Add `tools.<id>.name` and `.keywords` to `src/i18n/common/en.ts`
   and `zh-TW.ts`. Search matches both languages.
3. **Icon.** Use an existing name from `src/components/ui/icons.ts`, or add a 24 px, 2 px stroke
   path there.
4. **Code.** Create `src/tools/<id>/`:
   - `<Name>Tool.tsx` wrapped in `<ToolPage id="<id>">` (modes as `tabs` with `useMode`);
   - pure logic in plain `.ts` files with `*.test.ts` beside them;
   - `i18n/en.ts` and `i18n/zh-TW.ts` (`Mirror<typeof en>`), registered at module load with
     `registerStrings('<id>', en, zh)`.
     Reuse `src/components/ui/` and, for file tools, `DropZone` and the metadata kit.
5. **Route.** `src/routes/<id>.tsx` with `createFileRoute`. Import only the tool component, which is
   split into its own chunk, and search-param helpers. Anything `validateSearch` uses lands in the
   entry chunk.
6. **README.** Update the tool count and the category table in `README.md` and `README.zh-TW.md`.
   Retake the home page screenshots in `docs/screenshots/` (both languages, light and dark): they
   show the whole tool grid.
7. **Server use.** If data leaves the browser, ask Terry first. Then: a Worker endpoint in `worker/`
   with a rate limit (`wrangler.jsonc`), `useServerConsent`, and the privacy steps in AGENTS.md.
8. **Check.** Run the commands in AGENTS.md, "Before you push" (the page sweep picks the tool up
   from the registry), then look at it at 1440 × 900 and on a phone, light and dark, both languages.

# Renaming or removing a tool

Removing a tool or changing its public URL needs Terry's approval first.

1. Change or delete the registry entry, route file, `src/tools/<id>/`, the `tools.<id>` strings and
   the README rows. When only the URL changes, keep the `id`: saved favourites use it.
2. Redirect the old URL (to `/` if the tool is gone): add `/old /new 301` to `public/_redirects`,
   creating the file if needed.
   Cloudflare applies it and keeps the query string. The Playwright server does not read it, so
   check it with `npm run build` and `npm run dev:worker`.
3. Point the matching targets in `src/shared/legacy.ts` at the new URL. That file only covers links
   from before v1.0.0 (`/home/...`, `/simple/...`, `#tool-...`).
