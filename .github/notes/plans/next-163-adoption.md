# Next.js 16.3 adoption

- Status: backlog
- Links: PR #786 (`agentRules: false`); #783 (the 16.3 bump); #784 (web functions on Node); PR #1010 (the Rust React Compiler); PR #1014 (Cache Components on)

`canary` runs `next@^16.3.0`, so the zero-config wins are already banked: lower dev memory, cached repeat builds, faster server rendering, fewer prefetch requests. This records what was assessed on top of that, and what was decided, so none of it gets re-litigated from the blog post alone.

## Adopted

**`agentRules: false`** (PR #786). Since 16.3, `next dev` upserts a managed agent-rules block, and creates `AGENTS.md` plus a `CLAUDE.md` holding `@AGENTS.md` when neither exists. `next dev` runs in `web/next/`, where neither exists, so it would create a second unmanaged pair beside the generated, symlinked root pair. Verified by calling the writer against an empty directory shaped like `web/next`: `{"agentsMd":"created","claudeMd":"created"}`.

**`experimental.turbopackRustReactCompiler`** (PR #1010). The React Compiler runs inside Turbopack instead of through Babel. The release claims 34% cold and 46% warm off `next dev` time-to-ready on a large app.

Measured here as cold `.next` to first `/console/users` render, three runs per arm, same warm turbo cache so package builds could not skew it:

| Arm   | Runs (ms)        | Mean     |
| ----- | ---------------- | -------- |
| Rust  | 5544, 5125, 4821 | **5163** |
| Babel | 5653, 5435, 5453 | **5514** |

About 6%, consistently in the Rust arm's favour but nowhere near the claimed figures, and the ranges overlap. Next reports the key as valid (`✓ turbopackRustReactCompiler`), so this is a real measurement, not a rejected flag.

First declined on that figure, since every fork inherits `next.config.ts` and the gain did not carry an experimental flag in a starter. Adopted since, on the owner's pick of the web/next modernization plan, which measured a cold `next build` at 10.16 s to 9.41 s wall (medians of 6 runs, minus 0.75 s, about 7%) with the client JavaScript equal to 0.1 KB. It is still an experimental flag.

A first measurement showed a 60% improvement and was wrong: the baseline arm built the workspace packages cold while the second read them from the turbo cache. Warm the cache in both arms before trusting any number from this.

## Spiked, declined, then adopted: Instant Navigations

**`cacheComponents` + `partialPrefetching`.** The headline feature, and the console tables are the case it is built for. Spiked by flipping `cacheComponents: true` in a throwaway worktree and curling every route against a live dev server, rather than reasoning from the blog post.

Dev boots clean (`- Cache Components enabled`, `✓ Ready in 326ms`), then **10 of 14 routes answer 500**. Only the marketing pages (`/`, `/hire`, `/resume`, `/waitlist`) survive the first request; `/blog`, `/docs`, `/dashboard` and the whole console fail. Two distinct causes, both hard errors, not warnings:

```
Error: Route segment config "dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it.
Error: Route segment config "revalidate" is not compatible with `nextConfig.cacheComponents`. Please remove it.
Error: Route "/": Next.js encountered the unstable value `Date.now()` while prerendering.
```

**Blocker 1: 15 route-segment exports across 10 files.** Every one has to be deleted and its behaviour re-expressed as `use cache` with a `cacheLife` profile, which is a per-route caching decision, not a mechanical rename.

| File                                           | Exports                    |
| ---------------------------------------------- | -------------------------- |
| `app/(console)/console/layout.tsx`             | `dynamic` (the admin gate) |
| `app/(content)/blog/[[...slug]]/page.tsx`      | `dynamic`, `revalidate`    |
| `app/(llms.txt)/llms-full.txt/route.ts`        | `dynamic`, `revalidate`    |
| `app/(llms.txt)/llms.txt/[[...slug]]/route.ts` | `dynamic`, `revalidate`    |
| `app/api/console/search/route.ts`              | `dynamic`                  |
| `app/og/blog/[[...slug]]/route.tsx`            | `dynamic`, `revalidate`    |
| `app/og/docs/[[...slug]]/route.tsx`            | `dynamic`                  |
| `app/og/home/route.tsx`                        | `dynamic`                  |
| `app/og/route.tsx`                             | `dynamic`                  |
| `app/sitemap.ts`                               | `dynamic`, `revalidate`    |

**Blocker 2: three `Date.now()` calls that were deliberate. Settled.** `app/layout.tsx` (twice) and `lib/fumadocs.tsx` appended `?t=${Date.now()}` to OG image URLs as a cache-buster, and under `cacheComponents` an unstable value read during prerender is an error. The buster stays and its source changes: `next.config.ts` fixes one build time through `compiler.defineServer`, and each URL ends in `?t=` that value, so no time is read during a prerender. The URL still moves on every build, in a Docker image too. The trade is small: a blog page's URL no longer moves on each 60 second revalidation, only per build.

**Blocker 3: the shape the app does not have.** 2 `<Suspense>` boundaries (around the root layout's navbar, whose `usePathname` read would otherwise block the prerender, and around the `(protected)` layout's gate, PR #1013), 0 `use cache` before PR #1014, 0 `loading.tsx` (the two authed ones were removed in #790). The payoff is a prerendered shell streaming into dynamic holes, so every dynamic route needs a shell designed for it. Nothing to migrate; something to design.

**Blocker 4: the two authed surfaces, which are the ones worth speeding up.** Both `(console)` and `(protected)` wait on `getConsoleSession()` / the session read, which runs `disableCookieCache: true`, deliberately, so a ban or a role change takes effect on the next request rather than up to five minutes later. Since PR #1013 `(protected)` waits inside a `<Suspense>` boundary, with the read still made per request, while `(console)` still blocks. An App Shell can only be prerendered above that read, so getting the session into the shell means accepting `stale >= 5 minutes` and giving that property up. Separately, the console's real 404 becomes a soft 200 with `noindex` once anything streams before the gate, the streaming caveat recorded in [console-notfound-status](console-notfound-status.md). Since PR #1014 the shell streams first on every console request, so a signed-in visitor below the rung and a signed-in miss answer that 200; `web/next/src/proxy.ts` keeps the signed-out 404 and the dashboard's 307 ahead of any stream.

Declined at first on that basis: it is a project with a caching design per route and a policy decision attached (session staleness; OG freshness is settled by Blocker 2), not a config flag.

**Adopted in PR #1014**, which turns on `cacheComponents` and `partialPrefetching` and settles Blocker 1: each export is gone, and each cached route says its lifetime. The blog, its layout, the sitemap, both llms routes and the blog image's page lookup cache under a `blog` profile in `next.config.ts` (60 second revalidate, 1 year expire, as `revalidate = 60` gave); the landing page and the OG image bytes cache under `max`. The docs and blog pages set `ensureStatic = "navigation"`, so a missing page still answers 404 and not the App Shell's 200. Blockers 3 and 4 stay open: both gated layouts set `instant = false` and get no shell yet, and the session read stays per request.

**Shells for the gated layouts: measured, then declined in PR #1016.** That PR dropped `instant = false` on both gated layouts and gave each a prerendered empty sidebar as its `<Suspense>` fallback. The first byte came sooner, and the page came later. Once a fallback paints, React shows the streamed content no sooner than 300 ms after the shell's first frame (`$RT+300` in its inline `$RC` script). On a local stack the console showed its frame and content together at 12 to 50 ms before, and its content at 330 to 380 ms with the shell. A saved closed sidebar also painted open for about 250 ms, since a prerendered shell cannot read the `sidebar_state` cookie, and the cookie-reading shell nested in it waits on the same 300 ms. So both layouts keep `instant = false`, and `(protected)` keeps PR #1013's streamed gate. Try a shell again only when the session check takes longer than about 300 ms.

## Assessed, not pursued

- **`catchError` custom error boundaries** - see [console-notfound-status](console-notfound-status.md); spiked on 16.3 against the soft-404 that entry then recorded, and it changed nothing.
- **Root params** (`next/root-params`) - no `[lang]` segment, no i18n.
- **Playwright `instant()` helper** - UI here is verified with agent-browser, not Playwright.
- **`experimental.useOffline`** - no offline requirement.
- **`import.meta.glob`** - fumadocs already owns MDX loading.
- **Immutable static assets** - adapter-level; belongs with the Vercel deploy work.

## Resolved by the upgrade

`next build` type-checks under TypeScript 7 again, so the `catalog:next` TS 6 pin from #724 is gone (removed in #783) and must not come back. On 16.2 the build logged `Detected @typescript/native-preview ... requires the standard typescript package` and finished its check in 85ms, checking nothing. On 16.3 there is no warning, the check takes ~1.3s, and an injected `const x: number = "str"` fails the build with `TS2322`. Re-verify that way rather than by reading timings: the old failure mode was silence.
