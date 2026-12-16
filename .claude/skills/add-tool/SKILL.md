---

name: add-tool
description: Add, rename or remove a tool in small-web-tools: registry entry, route, strings in both languages, icon, privacy and tests. Use whenever a task adds a new tool page or changes a tool's URL.
---

# Adding a tool

Removing a tool or changing a public URL needs Terry's approval first (see AGENTS.md).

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
5. **Route.** `src/routes/<id>.tsx` with `createFileRoute`. Keep it tiny: anything it imports
   lands in the entry chunk. Then run `node scripts/gen-namespaces.mjs` (dev and build do it too).
6. **Old URLs.** If the tool replaces an old one, map the old slug in `src/shared/legacy.ts`.
7. **Server use.** If data leaves the browser: Worker endpoint in `worker/` with a rate limit,
   `useServerConsent`, a row on the Privacy page (both languages), `PRIVACY.md` and
   `PRIVACY.zh-TW.md`, and the CSP in `public/_headers`. This changes the privacy promise, so
   ask Terry first.
8. **Check.** `npm run verify`, `npx playwright test` (the page sweep picks the tool up from the
   registry), then look at it at 1440 × 900 and on a phone, light and dark, both languages.
