# Console not-found status and the anonymous white flash

- Status: backlog
- Links: PR #691 review; PR #758 review

## The status: a real 404 at every rung

A `notFound()` inside the `(console)` area answers HTTP 404, from the layout's gate and from a page alike. Measured on 2 Dec 2026 at canary `bcf4fa74` (next 16.4.6) with curl, on a build served from `.next/standalone` and again on `next dev`, with `/console/users` as the control:

| Path                                       | Signed out | Below the rung | Owner |
| ------------------------------------------ | ---------- | -------------- | ----- |
| `/console`                                 | 404        | 404            | 200   |
| `/console/nothing-here`                    | 404        | 404            | 404   |
| `/console/docs/does-not-exist`             | 404        | 404            | 404   |
| `/console/users` (control)                 | 404        | 404            | 200   |
| `/console/waitlist` with `waitlist: false` | 404        | not measured   | 404   |

The last row is the build alone. Every 404 above carries the title `Console | ZeroStarter`.

This entry first recorded a 200 for the page-level cases: a missing docs slug, an unknown path through the `[...unmatched]` catch-all, and a page whose feature flag is off. That no longer reproduces; which Next version changed it is not measured. The catch-all still exists so a forbidden page and a nonexistent one cannot be told apart, and both now answer 404.

The 404 holds only while nothing streams before the `notFound()`. Once a `<Suspense>` boundary or a `loading.tsx` above it starts the response, Next has sent the 200, and a later `notFound()` renders the not-found UI with `noindex` under that 200 ([Streaming: the HTTP contract](https://nextjs.org/docs/app/guides/streaming#the-http-contract)). `tests/web/next/src/app/(console)/console/layout.e2e.test.ts` pins the signed-out 404 and `[...unmatched]/page.e2e.test.ts` the owner's.

## The anonymous white flash (PR #758)

An anonymous visitor hitting any `/console` URL is refused by the layout gate, and a layout-thrown `notFound()` cannot unwind into the parent layout that has already begun streaming, so Next serves its internal fallback: a document with an empty body carrying `NEXT_HTTP_ERROR_FALLBACK;404`. The browser paints white, hydrates, and only then renders the 404. Adding an app-level `not-found.tsx` (which #758 did) themes every other 404 but cannot reach this one.

Two exits, both rejected for now. Rendering the not-found from the layout instead of throwing removes the flash and themes it, at the cost of returning 200 where a real 404 is returned today. Gating in middleware removes the flash, with a real status and no React render, but adds a middleware layer and a session lookup per console request.

Scope check: it is one white paint, for someone with no console access typing a gated address directly, on a noindex area. Every console path still answers identically at every rung, so nothing is enumerable either way.

Low severity: the correct not-found UI shows (no content leaks), and `/console` is `robots: noindex` and gated at member and above, so there is no SEO cost. A real fix is framework-rooted (decide access before the render, e.g. in middleware); not worth that surgery for a noindex, gated area.

## Next 16.3's `catchError` did not change the status (spiked on 16.3)

A record of a spike on 16.3, when the page-level paths still answered 200. 16.3 says error boundaries previously "interfered with application code that called `notFound` or `redirect`", which reads like that 200. It is a different mechanism, and converting the boundary changed nothing.

Spiked by rewriting `(console)/console/error.tsx` onto `catchError` from `next/error` and re-measuring against a live dev server, with `/console/users` as a control:

| Path                       | Before | With `catchError` |
| -------------------------- | ------ | ----------------- |
| `/console/does-not-exist`  | 200    | **200**           |
| `/console/users` (control) | 200    | 200               |
| `/nope-at-root` (control)  | 404    | 404               |

What 16.3 fixed is a boundary swallowing the `notFound` signal. What happened then was the status line being committed before the page-level `notFound()` fired, which no boundary can reach. Reverted.

Watch the control: an earlier run of this spike showed 404 and looked like a fix, because the dev server had died and every path was answered by the proxy. `/console/users` returning 404 was the tell.
