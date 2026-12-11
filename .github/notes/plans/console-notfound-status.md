# Console not-found status and the white flash of a thrown notFound

- Status: backlog
- Links: PR #691 review; PR #758 review; PR #1049 (the cookie check before the render); PR #1051 (Cache Components)

## The status: a real 404 with no session cookie, a 200 with noindex with a session cookie

With no session cookie, every console path answers HTTP 404 from a rewrite in `web/next/next.config.ts` (PR #1049, below), before any render. With a session cookie, a `notFound()` from the layout's gate or from a page answers 200 with `noindex` since PR #1051 turned on Cache Components: the app's prerendered shell starts the response before the gate runs. Measured on 2 Dec 2026 with curl on PR #1014's production build (next 16.4.6), with `/console/users` as the control:

| Path                                       | Signed out | Below the rung | Owner        |
| ------------------------------------------ | ---------- | -------------- | ------------ |
| `/console`                                 | 404        | 200            | 200          |
| `/console/nothing-here`                    | 404        | 200            | 200          |
| `/console/docs/does-not-exist`             | 404        | 200            | 200          |
| `/console/users` (control)                 | 404        | 200            | 200          |
| `/console/waitlist` with `waitlist: false` | 404        | not measured   | not measured |

Every answer above sends `private, no-cache, no-store` and `noindex`. The 200s below the rung and the owner's two misses carry the not-found page; the owner's `/console` and `/console/users` are the pages themselves. Before PR #1051 every signed-in miss answered 404 too (measured at canary `bcf4fa74` with curl, on a build served from `.next/standalone` and on `next dev`).

This entry first recorded a 200 for the page-level cases: a missing docs slug, an unknown path through the `[...unmatched]` catch-all, and a page whose feature flag is off. That stopped reproducing on a later Next version (which one is not measured), until PR #1051's shell brought the 200 back for every signed-in miss. The catch-all still exists so a forbidden page and a nonexistent one cannot be told apart, and both answer alike.

The 404 holds only while nothing streams before the `notFound()`. Once a `<Suspense>` boundary or a `loading.tsx` above it starts the response, Next has sent the 200, and a later `notFound()` renders the not-found UI with `noindex` under that 200 ([Streaming: the HTTP contract](https://nextjs.org/docs/app/guides/streaming#the-http-contract)). Under Cache Components that start is the shell, so every signed-in console request streams first. `.tests/web/next/src/app/(console)/console/layout.e2e.test.ts` pins the signed-out 404, `[...unmatched]/page.e2e.test.ts` the owner's 200 with `noindex`, and `(access)/users/page.e2e.test.ts` the one below the rung.

## The white flash of a thrown `notFound()` (PR #758)

Every `notFound()` thrown during a render answers its status (a 404, or the 200 a started shell has already sent) in Next's internal fallback: a document with `<html id="__next_error__">` and an empty body carrying `NEXT_HTTP_ERROR_FALLBACK;404`, with the not-found UI in the payload alone. The browser paints white, hydrates, and only then renders the 404. Measured at canary `bcf4fa74`: the layout gate's refusal (signed-out `/console`), a page's own call at the owner's rung (`/console/nothing-here`, `/console/docs/does-not-exist`), and a page outside the console (`/docs/does-not-exist`, `/blog/does-not-exist`). The app-level `not-found.tsx` (which #758 added) reaches the HTML, in the themed root layout, only for a path no route matches (`/nothing-at-root`, `/dashboard/nothing-here`).

Two exits for the gate's case. Rendering the not-found from the layout instead of throwing removes the flash and themes it, at the cost of returning 200 where a real 404 was returned then: rejected. Gating in middleware removes the flash, with a real status and no React render, and was first rejected because it adds a middleware layer and a session lookup per console request.

A visit with no session cookie takes the second exit's result with neither cost: no middleware layer and no lookup. A `beforeFiles` rewrite in `web/next/next.config.ts`, applied only when the `Cookie` header holds no session cookie of this site's own name (another site's on a shared parent domain does not count), sends a `/console` request to a path no route matches, so it gets the themed root not-found in its HTML with a real 404, and the console never renders. Next applies it from its routing table before any render. A visitor who holds a session cookie below the rung, or one whose session has ended, still reaches the layout's gate. That gate reads under `<Suspense>` with the shell's outline as its fallback, as the dashboard's does (PR #1106), so its answer and a console page's own render in the themed document after it streams, with no white paint; a `notFound()` outside any boundary (a docs or blog page's) still arrives in the fallback document.

Scope check for what remains: it is one white paint on a 404, for a visitor who typed or followed a dead address. Every console path still answers alike at every rung: the same status, headers and rendered page, not the same bytes, since the route data Next sends names the path. No console data reaches a visitor below the rung.

Low severity: the correct not-found UI shows (no content leaks), and a signed-in answer carries `noindex`, so there is no SEO cost. A real fix is framework-rooted (decide before the render, e.g. in middleware); not worth that surgery for one paint on a dead address.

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
