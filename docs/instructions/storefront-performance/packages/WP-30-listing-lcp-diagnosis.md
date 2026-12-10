# WP-30 — Diagnose the unfiltered listing's two-level simulated LCP

**Depends on:** WP-29 merged (PR #11, `e8aa25d`) and CI report upload (PR #12, `8e79a57`); WP-25c and the
"CCS listing LCP diagnosis" method in the progress log.
**Execution status:** maintained in the designated progress log.
**Progress log:** `docs/progress/storefront-performance/progress_log.md`.

## Goal

Explain, from CI reports and controlled local captures, why the simulated LCP of `/shop/c/wallboxes`
falls into two levels about 400 ms apart, and what decides which level a run lands on. Produce one
evidence-backed, narrowly scoped optimization proposal that would keep the median clearly under the
unchanged 2500 ms gate, or record why the evidence cannot identify one. This is diagnosis only: no
implementation, no threshold change, no gate waiver.

## Context (measured 2026-12-05 to 2026-12-10; Linux CI, LHCI median-run, 5 runs per URL)

- After WP-29 every shop route downloads a 4,090 B locale file, and the CCS listing is stable:
  2476–2498 ms against its 2600 ms gate.
- The unfiltered listing has two levels in both CI runs of PR #12 (product code equals `e8aa25d`):
  run `48523778455`: 2028, 2029, 2432, 2435, 2520 ms (median 2432);
  run `48523757243`: 2194, 2291, 2426, 2433, 2547 ms (median 2426).
  The first `main` run after the WP-29 merge (`47520070693`, `e8aa25d`) failed this route with a median
  of 2562.4 ms. Its reports were not uploaded (the bug PR #12 fixed). Product page: 2023–2484 ms.
- In every listing run the LCP element is the same eager first card image
  (`img.product-card__image`, `_ipx/f_webp&w_800/shop/wallbox-compact-11-1600.jpg`, ~4.9 KB,
  priority High). Observed image requests end within 446 ms in fast and slow runs alike.
- LHR LCP breakdown of the median runs: TTFB ~458 ms, load delay 0–277 ms, simulated load time
  1514–1636 ms, render delay 170–338 ms. A ~1.5 s simulated load time for a ~5 KB image suggests the
  image is queued behind other requests in the simulated network graph. This is a hypothesis, not a finding.
- The listing makes 48 requests, the CCS listing 43. Cards with index < 3 are eager
  (`app/pages/shop/c/[category].vue`), the rest are lazy.
- From PR #12 onward CI uploads `lighthouse-shop-reports` (LHR JSON/HTML only, no traces). The offline
  `LanternLargestContentfulPaint` replay needs `--save-assets` traces and devtools logs, so it needs local captures.

## Read

- `AGENTS.md`, `docs/instructions/work-package-workflow.md`, `context.md`, `measure.md`.
- Progress log: WP-25c handoff (capture command) and "CCS listing LCP diagnosis" (method, offline replay).
- `lighthouserc.shop.cjs`, `scripts/lighthouse.mjs`, `.github/workflows/ci.yml` (artifact names).
- `app/pages/shop/c/[category].vue` and `app/components/shop/ShopProductCard.vue` (image markup,
  loading/fetchpriority), only as far as needed to explain a measured path.
- Installed Lighthouse Lantern code for request queuing, connection reuse and LCP node selection: bounded reads.

## Files you may change

- This package, its row in `packages/README.md`, and the progress log.
- Temporary `.wp30-capture.mjs` to run the captures; remove it before handoff.
- Local diagnostic output under `.lighthouseci-shop-wp30-diagnostics/`. It is not product source,
  is not staged, and must not overwrite earlier evidence.

## Constraints and exclusions

- No product code, configuration, CSS, image markup or quality, route rules, headers, caches, scripts,
  tests, CI, dependencies, lockfiles, thresholds or budgets change. Any optimization is a later package.
- One fresh production build of current `main`. At most ten local captures of `/shop/c/wallboxes`,
  plus at most five of `/shop/c/wallboxes?connector=ccs` as the stable comparison. Use the shop collect
  settings (four categories, mobile, simulated throttling, installed Playwright Chromium) with
  `--save-assets` and `--lantern-data-output-path`, as in WP-25c.
- Download CI artifacts only through the authenticated `gh` CLI. Do not commit reports.
- Local Windows absolute LCP differs from CI. Compare graphs and levels, not absolute values.
  If local runs show only one level, say so, analyse the CI LHRs, and do not invent a mechanism.
- Stop and record evidence if captures fail. Do not retry indefinitely.

## Acceptance criteria

- [ ] Every CI run with uploaded shop reports since PR #12 has its per-run listing LCP recorded. The
      fast and slow levels are compared: LCP node, terminal simulated node, image request timing and priority.
- [ ] Local captures: offline Lantern replay reproduces the report LCPs. If not, the mismatch is
      recorded. The node or edge that separates the two levels is named, or "not identified" with the evidence.
- [ ] One proposal (e.g. preload or priority of the first card image, fewer competing early requests,
      or keep as is) with its expected effect from a same-trace counterfactual. Or none, with the reason.
- [ ] No product/config/test/CI change. Temporary script removed, processes stopped.
- [ ] Progress-log handoff recorded; ready for human review and a decision on any follow-up package.

## Verification commands

- `gh run download <run> -n lighthouse-shop-reports -D <local dir>` for each analysed CI run.
- `npm run build`, then production server plus legacy (see `measure.md`), then `node .wp30-capture.mjs`.
- `git status --short` shows only this package, the README row and the progress log.

## Blockers and handoff

Follow the shared workflow. If the two levels cannot be reproduced or explained within the capture
limit, record the evidence and stop. A threshold or gate change is a human decision, never part of
this package. Human acceptance is required for Done.
