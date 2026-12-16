---

name: fix-bug
description: Diagnose and fix a defect in small-web-tools: a tool that throws, shows wrong output, breaks on a phone, loses a translation, mishandles a file, or an API that answers wrongly. Use for any report that something is broken, including Chinese reports such as 壞掉了, 沒反應, 顯示錯誤.
---

# Fixing a bug

1. **Reproduce first.** Run the site (`npm run dev`, plus `npm run dev:worker` for API tools) and
   repeat the report in a browser at the reported size and language. If it needs a file, make
   the smallest file that shows it.
2. **Find the layer.** Wrong numbers or output usually live in the tool's plain `.ts` logic;
   layout and states in the `.tsx`; missing or wrong text in `i18n/`; API answers in `worker/`.
3. **Write the failing test**: a unit test next to the logic, or a Playwright test in `e2e/` when
   the bug only shows in a browser (layout, downloads, CSP, accessibility).
4. **Fix the cause**, not the symptom. Keep the change small and in the same style.
5. **Check**: `npm run verify`, `npx playwright test`, and the original steps in a browser.
6. **Ship**: branch, pull request with before/after screenshots for visible bugs, merge when
   `Verify` is green, tag a PATCH release (see AGENTS.md).
