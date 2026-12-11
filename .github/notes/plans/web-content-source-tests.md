# Unit-test the pure web seams

- Status: backlog
- Links: PR #691 review; PR #754 review

`web/next/src/lib/content.ts` is the load-bearing gate for docs/blog/console (`enabled`, `getPageOr404`, `pages`, `params`, `tree`), but it has no unit tests; PR #691 verified it via browser + authenticated-SSR e2e instead.

The harness is no longer what it waits on: pure web modules are tested under `.tests/web/next/src/lib/` today. What it needs is module mocks, which no test in the suite uses yet, since `content.ts` imports the fumadocs collections (`@/lib/source`, whose `defineDocs` from `fumadocs-mdx/macro` throws outside the bundler), `next/navigation` and `fumadocs-ui/mdx`. With those mocked, assert `contentSource(kind)` against a mocked `features`: `enabled` follows the flag, `getPageOr404` 404s when off (and for blog gates unpublished posts via `isPublicBlogPage`), and `pages()`/`tree()` return empty and `params()` the bare index when off. That one seam backs every gated surface, so it is the highest-leverage place to add the first web unit tests.

## Data-table layout math (PR #754)

The data table's layout math is no longer part of this gap: `measureLabelPx`, `autoWidthUnits`, `applyColumnManager`, and the slack rule moved to `web/next/src/lib/data-table-layout.ts` and are covered in `.tests/web/next/src/lib/`. That was worth a module boundary because the functions are genuinely pure and decide every rendered width; the same trade was declined for a router's validation schema, which would have meant a file per schema (see `shared-contracts-package.md`).

What still needs a harness is anything that has to render: the `DataTable` region itself (virtualization, the load-more effect, the error and empty branches), `DataTableCellText`'s truncation measurement, and the toolbar and faceted-filter interactions. Those are verified in a browser today.

`web/next/src/lib/api/bulk.ts` needed no harness and is covered in `.tests/web/next/src/lib/api/`: it is pure, and it now backs every multi-row action in the console (PR #758).

Api-side helpers are reachable only once they sit outside a router (importing one boots the db client and Better Auth, which throws on CI's dummy secret): `lib/sql.ts` is tested under `.tests/api/hono/src/lib/`, while the router's own validation schema is not, since a file per schema is fragmentation the test runner does not justify. See `shared-contracts-package.md`.
