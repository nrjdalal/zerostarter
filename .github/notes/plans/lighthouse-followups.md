# Lighthouse follow-ups that are product tradeoffs

- Status: icebox
- Links: the Lighthouse audit of zerostarter.dev, 2026-07-04 (deleted once folded in here), PR #653 (the fixes that shipped), PR #636 (the diagnosis-only draft it superseded, closed)

## The concern

The audit's fixes shipped: the contrast defect, the two marketing fonts preloading on every page, and the decorative backdrops leaving the hydration window. Measured on the preview, mobile Performance went from 91 to 99, Accessibility from 96 to 100 and LCP from 2.9s to 2.0s. Four follow-ups were pulled out of that pass because each one trades something a visitor or the product sees for a number, and none had been ruled on. The first and the third are now settled by measurement; the other two still describe the code:

- **PostHog on first load, and the browser floor: settled.** PostHog now loads after the page has loaded, off every route's first load. The `browserslist` key moves nothing: `defaults`, no key and a floor at version 120 give byte-identical Turbopack output. The legacy JavaScript that Lighthouse reported, about 14 KB by its own estimate, was Next's stand-ins for old browsers, which that key does not reach. The Next patch in `.github/notes/dependencies.md` now keeps the one that a supported browser can need, and Lighthouse 13.9.1 no longer reports any. The measured saving is 1.3 KB a page, 0.4 KB with gzip.
- **The fumadocs stylesheets in the root.** `web/next/src/app/globals.css` imports `fumadocs-ui/css/neutral.css` and `preset.css`, about 40KB and 280ms of render-blocking CSS on pages that are not docs. Scoping them to the docs route group has a coupling risk: the landing page's code blocks take their colour from fumadocs' `.shiki` rule, so the split has to re-add that rule or the snippets render colourless.
- **No long cache lifetime on `/marketing` assets: settled, no.** Lighthouse does not flag them, so a long lifetime moves no Lighthouse number. Measured 2026-12-13: a production build answers every `/marketing` file with `public, max-age=0`, and zerostarter.dev with `public, max-age=0, must-revalidate`. Lighthouse 13.7.0's `cache-insight` on the landing page scores 1 with 0 items, on both the local production build and zerostarter.dev. Both audits skip a file whose `max-age` is 0: Lighthouse 13.7.0 through `@paulirish/trace_engine` 0.0.70 (`models/trace/insights/Cache.js:168`, "Ignore if a non-positive number", and `:173`, which also skips a lifetime of 30 days or more), and Lighthouse 12.8.2 (`core/audits/byte-efficiency/uses-long-cache-ttl.js:224`). A short lifetime, such as a day, is the one change that would make Lighthouse start flagging them. A year-long `immutable` header would still save a returning visitor about 19 revalidation requests per landing visit (estimated: the landing page's HTML names 26 `/marketing` SVGs, 14 of them 7 light and dark pairs of which a visitor loads one each, and Lighthouse's load fetched 18 of them without a scroll; `fumadocs.png` loads through `/_next/image`, which a `/marketing` header does not reach). On zerostarter.dev each deploy already gives those URLs a new `?dpl=` query, so there the saving lasts only until the next deploy; on a host without one, a replaced `/marketing` file would need a new name to reach a returning visitor, so it is not taken.
- **The grain off-screen, and the grid under reduced motion.** `background-gradient.tsx` pauses when the tab is hidden and after 30 s with no input, not when it scrolls out of view. `landing-background.tsx` skips its pointer tracking under `prefers-reduced-motion` but still renders its DOM grid. Both change what some visitors see.

## Context

The LCP scare that made the stylesheet split look urgent was run variance: a single run read 4.8s and the confirmation run returned to 2.9s. With the shipped fixes the site already scores 99 to 100 everywhere, so each item here buys a small number at a visible cost.

## Open question

For each of the two still open, whether the number is worth what it costs: a coupling between the landing page and the docs stylesheet, and the brand's motion. A recorded "no" closes an item as well as a fix does.
