# WP-31 — Drop the four remaining prefetch hints from shop pages

**Depends on:** accepted WP-30 (diagnosis and proposal) and WP-28 (`scripts/lib/prefetch-policy.mjs`).
**Execution status:** maintained in the designated progress log.
**Progress log:** `docs/progress/storefront-performance/progress_log.md`.

## Goal

Shop HTML no longer carries any `<link rel="prefetch">` hint, so these requests never start inside the
simulated LCP window. This should keep the `/shop/c/wallboxes` median clearly under the unchanged
2500 ms gate. No threshold, budget, Lighthouse-config or measurement change.

## Context (WP-30, 2026-12-10)

- Production shop HTML still carries four prefetch hints after WP-28. Their manifest entries in a
  current build (`.output/server/chunks/virtual/precomputed.mjs`) are:
  - `error-404.<hash>.css` and `error-500.<hash>.css`: the CSS of Nuxt's error pages. WP-28 turned
    prefetch off for the error-page scripts only; their CSS entries still have `prefetch: true`.
  - `_<hash>.js` with `name: "useCsrfToken"`: a shared chunk imported by `layouts/default.vue`,
    `pages/login.vue` and other portal pages. The shop never runs it.
  - `components/ShopVitals.client.vue` (`<LazyShopVitals />` in `app/layouts/shop.vue`): the shop runs it
    after hydration, and it loads as a real script anyway (`type=Script`, priority High).
- Lantern keeps only requests that start before the observed LCP and simulates at most 10 at once.
  - In CI, the 5 listing runs where these four started after the observed LCP measured 2008–2194 ms.
    The 15 runs where they started before it measured 2291–2547 ms. These figures are observational:
    CI stores no traces.
  - Same-trace counterfactual on 10 local listing runs: removing all four prefetch requests, but
    keeping the real ShopVitals load, saves 73–150 ms per run (median 2782 → 2633 ms; CCS 2707 → 2558 ms).
  - Removing one, two or three of them saves nothing (≤ 2 ms). All four must go.

## Read

- `AGENTS.md`, `docs/instructions/work-package-workflow.md`, `context.md`, `measure.md`.
- Progress log: WP-28 and WP-30 handoffs.
- `scripts/lib/prefetch-policy.mjs`, `nuxt.config.ts` (`build:manifest` hook), `tests/unit/prefetch-policy.test.ts`,
  `tests/e2e/shop-prefetch.spec.ts`.
- `app/layouts/shop.vue`, `app/components/ShopVitals.client.vue` and the tests that cover shop vitals.

## Files you may change

- `scripts/lib/prefetch-policy.mjs`: extend the policy. Key it on stable manifest data (`src`, `name`,
  the error pages' own `css` list), never on hashed file names.
- `nuxt.config.ts`: the comment above the `build:manifest` hook only.
- `tests/unit/prefetch-policy.test.ts`, `tests/e2e/shop-prefetch.spec.ts`.
- This package, its row in `packages/README.md`, and the progress log.

## Constraints and exclusions

- No change to budgets, `lighthouserc*.cjs`, `scripts/lighthouse.mjs`, route rules, image markup,
  dependencies or lockfile. No threshold or gate change.
- Only `prefetch` flags change. `preload`/modulepreload of chunks a page needs stays as it is.
  Error pages, login, portal pages and shop vitals keep working; they load on demand.
- If any of the four hints cannot be removed without breaking behaviour or a test, stop and record it.
  Removing fewer than four has no measured effect, so do not ship a partial change.

## Acceptance criteria

- [ ] Production HTML of the four shop Lighthouse routes (listing, CCS listing, product, cart) has
      no `rel="prefetch"` link. Unit and production E2E tests were observed failing before the
      change and pass after.
- [ ] An unknown product still renders the 404 page after client-side navigation. Login and a
      portal page still work. ShopVitals still loads and reports on shop pages.
- [ ] `npm run budget` exits 0 with unchanged budgets; `npm run check` passes.
- [ ] `npm run lighthouse:shop` results are recorded before and after, locally. Local Windows LCP
      has failed on unchanged code before; Linux PR CI is authoritative. PR CI per-run listing LCPs
      are recorded, plus how many runs land on the fast level.
- [ ] The diff is inspected and the progress-log handoff recorded. Ready for human review.

## Verification commands

- `npx vitest run tests/unit/prefetch-policy.test.ts`
- `npm run build`, then the production server and
  `npx playwright test --project=shop --project=auth --workers=1` (production run)
- `npm run budget`, `npm run check`, `npm run lighthouse:shop`
- `gh run download <run> -n lighthouse-shop-reports -D <local dir>` for the PR CI run

## Blockers and handoff

Follow the shared workflow. If CI listing runs still land on the slow level with all four hints gone,
record the per-run evidence and stop. A gate change is a human decision. Human acceptance is
required for Done.
