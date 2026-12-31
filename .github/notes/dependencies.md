# bun audit

> [!NOTE]
> This file is the canonical record of dependency-audit overrides/exceptions (`bun audit --audit-level high` runs in the pre-push hook on canary). It intentionally exists even when no overrides are required, do not delete it.

> bun audit --level high

## Catalog ranges

Every `catalog` entry uses a caret range, and `packages/scripts/src/deps-manager.ts` enforces it on `postinstall`:

- An exact version (`1.2.3`), a partial (`4.7`, `5`) or a tilde (`~1.2.3`) is rewritten to a caret, and each change is printed under `[INFO] Normalized catalog ranges to caret`.
- Normalization runs _after_ the auto-move step, so a spec promoted into the catalog from a workspace dep is caught in the same run. That matters because `bun add` writes a workspace dep, and `bun add -E` writes an exact one.
- Anything it cannot convert safely is left untouched and reported under `[INFO] Catalog ranges that are not caret and cannot be converted safely`: compound ranges (`>=4.4.3 <5`), wildcards (`2.x`), and dist-tags (`latest`). Fix those by hand.
- Non-range specs are skipped silently, since a caret is meaningless for them: `workspace:`, `file:`, `link:`, `portal:`, `npm:` aliases, `github:owner/repo`, and git or http URLs.

Rewriting a spec after resolution leaves `bun.lock` holding the old spec string until the next install, so the first `bun install` after a pin fixes `package.json` but leaves the lockfile one step behind. A second `bun install` heals it. Committing the intermediate state is harmless: `bun install --frozen-lockfile` compares the resolved package set rather than the recorded spec, verified to pass in both directions without rewriting the lockfile. This matters because every install in the workflows, the Dockerfiles and both `vercel.json` files runs with `--frozen-lockfile`.

Note that a caret on a prerelease widens it more than it may look: `^2.0.14-beta.1` admits `2.0.14-beta.2` and every later `2.x`. A prerelease is the one spec most often pinned on purpose, so if an exact prerelease matters, record the reason here before the rule rewrites it.

The rule has **no opt-out**, so no pin survives an install, whatever reason is recorded here. Pinning something deliberately means changing the rule itself in `packages/scripts/src/deps-manager.ts`, for example adding an allowlist it skips, and writing down why in this file. That was left out on purpose: there is nothing to exempt today, and an unused config key is worse than adding one when a real case appears.

Enforcement is only partial by design. Specs the rule cannot convert are reported and the script still exits 0, so a compound range such as `>=4.4.3 <5` survives an install with nothing but a line of `postinstall` output. Failing the install instead would block work for a range that may be perfectly deliberate, so the auto-convertible half is enforced and the rest is advisory.

## Release age

`bunfig.toml` holds Bun's install settings. Under `[install]`, `minimumReleaseAge = 86400` makes `bun install`, `bun add` and `bun update` take only versions published at least 1 day ago, so a hijacked release has time to be caught and pulled before it lands here. A version `bun.lock` already holds still installs, `--frozen-lockfile` included. `bun outdated -r` marks a version the age keeps back with `*`, and the next refresh after its first day takes it. A package that has to move sooner, for a fix in a fresh version, goes in `minimumReleaseAgeExcludes`: by name to exempt every version, or as `name@version` for one. Record the reason here. The list always holds `@types/bun` and `bun-types`, since `@types/bun` pins `bun-types` to its own version and both move with the Bun pin on the day a Bun version ships. `telemetry = false` at the top of the file turns off Bun's telemetry, as `DO_NOT_TRACK` does.

## Held versions

A version the catalog range admits but the lock keeps back, because the newer one breaks the build. The range stays a caret; the hold lives in `bun.lock` alone, so a refresh (`bun update -r --latest`) moves past it and hits the break. Read each entry before a refresh, and move the group forward only with its fix.

No version is held today. `packages/auth` lists `zod` with no import of it: its exported type names zod's types, and TypeScript 7.1 writes the type as `any` when the package cannot resolve them, so `bun run check-types` then fails in `web/next`.

## Patched dependencies

A package `bun patch` edits in place: its patch file sits under `.github/patches/`, and root `patchedDependencies` keys it to one exact version. `bun patch --commit` writes to `patches/` at the root unless it is given `--patches-dir .github/patches`. A refresh that moves the package leaves the patch behind, so drop the patch once the new version carries the fix, or redo it with `bun patch` on the new version. A workaround in this repo's own code for a package's bug sits here too, until its exit criteria are met.

- **`@standard-community/standard-json@0.4.1`** (`.github/patches/@standard-community%2Fstandard-json@0.4.1.patch`): its zod converter loads the optional `zod-to-json-schema` through a helper whose `try` sits outside each `import()`, so where that package is not installed `bun build` cannot resolve it and the API bundle fails. The patch puts each `import()` in its own `try`, which `bun build` treats as optional. It also takes only `toJSONSchema` from `zod/v4/core`: returning the whole module keeps every export, every zod locale included, which grew the API bundle by 330 KB. `files-sdk` installs `zod-to-json-schema`, so `bun build` would now find it and add 83 KB for zod 3 schemas we do not have: both build scripts in `api/hono/package.json` pass `--external zod-to-json-schema`, and the guarded import then falls back.
  - **Risk:** the key names 0.4.1 alone, so a refresh that moves standard-json leaves the new version unpatched. With the `--external` flag the API bundle still builds, so nothing goes red: it only grows by the 330 KB again, until the patch is dropped or redone.
  - **Exit criteria:** standard-json ships [standard-json#42](https://github.com/standard-community/standard-json/pull/42), which makes the same `try` change, and a fix that imports `toJSONSchema` alone; then delete the patch file and its `patchedDependencies` entry.
- **`next@16.5.3`** (`.github/patches/next@16.5.3.patch`): two parts with nothing in common, so each ends on its own. When one ends, take its file out of the patch and its test out of `.tests/github/patches/next@16.5.3.test.ts`, and the other stays. When both have ended, delete the patch file, its `patchedDependencies` entry, the test file and that file's row in `.agents/skills/runtime-apis/index.md`.
  - **Risk, for both:** the key names 16.5.3 alone, so a Next bump that lacks a fix leaves the new version unpatched: `bun install` only warns that the patch no longer applies, the test goes red, and that part's fault is back until the patch is redone.
  - **The rejected promise:** when a prerender's signal is already aborted, `makeHangingPromiseWithError` in `dist/server/dynamic-rendering-utils.js` returns a bare `Promise.reject(error)` with no handler. Under Bun the build's export worker prints that rejection, so `next build --bun` logs a `CLIENT_HOOK_DYNAMIC` "outside of `<Suspense>`" error for each URL hook on each route with fallback params; a build under Node logs none. The patch attaches the same no-op `catch` the other branch has, as [next.js#99676](https://github.com/vercel/next.js/pull/99676) does. On canary it takes the `--bun` build from 9 such errors to 0, with the same route table.
    - **Exit criteria:** Next ships [next.js#99676](https://github.com/vercel/next.js/pull/99676) or another fix for [next.js#99575](https://github.com/vercel/next.js/issues/99575).
  - **The stand-ins for old browsers:** `dist/client/app-globals.js` loads `dist/build/polyfills/polyfill-module.js` on every page, ten stand-ins that no `browserslist` setting reaches. The browsers that Next supports (Chrome, Edge and Firefox 111, Safari 16.4) have nine of the ten, so the patch keeps `URL.canParse` alone, which came with Chrome and Edge 120, Firefox 115 and Safari 17. It takes 1.3 KB off every page, 0.4 KB with gzip, and Lighthouse no longer lists legacy JavaScript.
    - **Risk:** a browser older than Next's floor gets no stand-in for the nine. A new Next can also add one that the floor needs, so read its file before you redo this part.
    - **Exit criteria:** Next ships [next.js#102009](https://github.com/vercel/next.js/pull/102009), which picks the stand-ins from `browserslist`. By its table, our `defaults` then gets `URL.canParse` alone too. The whole file stays in the package, so check a built page's scripts: only the `noModule` one may still hold `trimLeft`.
- **`next`, worked around in `start`** (`web/next/package.json`): `start` deletes `.next/standalone/web/next/.next/server/route-cache` before the server starts, because Next.js keeps stored pages with no build id, so a new build can serve a page an older one stored: a static page then runs the old build's code, and on a page the server finishes for each request React never starts. This began with [next.js#99482](https://github.com/vercel/next.js/pull/99482), first in 16.4.0-canary.54.
  - **Risk:** low. Each restart drops the pages the last server stored: a prerendered page comes from the build again, and any other is made again on its first visit.
  - **Exit criteria:** the Next we use fixes [next.js#103792](https://github.com/vercel/next.js/issues/103792); then set `start` back to `bun .next/standalone/web/next/server.js` and delete `.tests/web/next/package.test.ts`.

## Peer ranges

A dependency whose peer range does not admit a version the catalog holds. `bun install` prints no warning for it and links the catalog's version, so nothing fails; the entry says why that version still works, and the upstream change that ends it.

None.

## Active overrides

### `domutils` → `^4.1.2`

- **Advisory:** six, all fixed in 4.1.0, for nested or wide documents that burn CPU or memory, or overflow the stack. High: [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) and [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr). Moderate: [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj), [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762), [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) and [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w). Together they affect `domutils >=1.0.0 <=4.0.2`.
- **Why an override:** the one copy comes through `svgo@4.1.0`, already latest, and its `css-select@6.0.0`, which declares `domutils: ^3.2.2`. No 3.x is patched, so neither an update nor a parent bump lifts it.
- **Risk:** low. It puts `css-select` one major past the range it declares, but `svgo` hands `css-select` its own adapter, so `domutils` is loaded and its functions stay unused. `svgo` runs only in `packages/scripts`, on the repo's own images and the build graph, and writes the same bytes with 3.2.2 and 4.1.2.
- **Exit criteria:** remove once `svgo` resolves `domutils >=4.1.0` on its own, which `css-select@7` (`domutils: ^4.0.2`) allows.

## Ignored advisories

An advisory with no patched version anywhere cannot be cleared by any of the three rungs, so the gate ignores it by ID instead. Each `--ignore` sits in both gates, `lefthook.yml` and `.github/workflows/auto-check-build.yml`, and the starter's docs quote them on two pages ([code quality](https://zerostarter.dev/docs/manage/code-quality), [contributing](https://zerostarter.dev/docs/contributing)). Remove it from each when its exit criteria are met.

None.

## Retired overrides

Kept as a record so a returning advisory is recognised rather than re-investigated from scratch.

- **`nanoid`** ([GHSA-2v37-7h3g-55p8](https://github.com/advisories/GHSA-2v37-7h3g-55p8), high): a custom alphabet generator loops indefinitely when `size` is zero, affecting `nanoid <3.3.17`. **No override was ever in place, and none is needed.** Recorded because the obvious fixes are all wrong here.
  - Only one copy was ever in range: `postcss`'s `nanoid@3.3.16`. `web/next` depends on nanoid directly (`catalog: ^6.0.1`, used by `customAlphabet` in `src/lib/utils.ts` for `slugify`) and `@scalar/types` declares `^5.1.6`; neither range admits `3.3.x`, so neither was affected.
  - **What cleared it:** `postcss@8.5.23` declares `nanoid: "^3.3.16"`, which already admits the patched `3.3.18`, so the vulnerable copy was only a stale lockfile pin. `bun audit fix` (Bun 1.4) bumped that one resolution in-range with no manifest change; it landed in #801.
  - **Do not reach for a bare `"nanoid": "^3.3.17"` override.** Bun applies a bare override to every copy in the tree, which drags the app's own runtime dependency down three majors and Scalar's down two. A nested `"postcss": { "nanoid": ... }` is not an answer either: Bun does not record a nested override, so it resolves to nothing at all.
  - **Do not reach for `bun update postcss`.** When this was recorded, it moved the root copy to `8.5.26` and left `@tailwindcss/postcss`, `next` and `shadcn` (no longer a dependency) each pinning their own `postcss@8.5.23`, so one shared vulnerable copy became three. Deleting the `postcss/nanoid` line and reinstalling is worse still: `bun audit` then passes because the lockfile no longer names the resolution, while `nanoid@3.3.16` is still physically installed. That is a false green.
  - **Verify with `grep -o '"nanoid@[^"]*"' bun.lock | sort -u`** (must list `3.3.18`, `5.1.16` and `6.0.1`) and `ls -d node_modules/.bun/nanoid@*`, which must not contain `3.3.16`. Check the tree, not just the audit.
  - **Exit criteria:** none to remove. If it returns, re-read this entry before touching `package.json`.
- **`fast-uri` → `^3.1.4`** ([GHSA-v2hh-gcrm-f6hx](https://github.com/advisories/GHSA-v2hh-gcrm-f6hx), high). Held up for `@commitlint/cli` (`ajv`) and `shadcn`. Both reached `fast-uri@3.1.4` on their own, meeting the recorded exit criterion, and the override was retired. A later advisory ([GHSA-7p8r-x3mc-p8w7](https://github.com/advisories/GHSA-7p8r-x3mc-p8w7)) then put `3.1.4` back in range and it was overridden a second time at `^3.1.5`; that one is retired below too. This entry is what made the second round recognisable rather than a fresh investigation.
- **`brace-expansion` → `^5.0.9`** ([GHSA-rgw5-rvv9-x895](https://github.com/advisories/GHSA-rgw5-rvv9-x895), high). Held up for `ts-morph`'s `minimatch` chain, which declared `^5.0.8`; a normal dependency refresh moved the tree past `5.0.9`, meeting the recorded exit criterion, and the override went with it in `chore: update deps` (50e262df).
- **`fast-uri` → `^3.1.5`** ([GHSA-7p8r-x3mc-p8w7](https://github.com/advisories/GHSA-7p8r-x3mc-p8w7), high). The second round on this package, held up for `ajv` (via `@commitlint/cli`) and `shadcn`. Both reached `>=3.1.5` on their own and it was retired in the same refresh.
- **`shell-quote` → `^1.10.0`** ([GHSA-395f-4hp3-45gv](https://github.com/advisories/GHSA-395f-4hp3-45gv), high). Held up for `concurrently`, which then resolved `shell-quote@1.9.0`, past the `<=1.8.4` affected range; `concurrently` has since been replaced by `bun run --parallel`, so the package is gone from the tree.
- **`esbuild` → `^0.28.1`**. Retired by decision, not because a parent caught up, so this one is an accepted exposure rather than a resolved one.
  - It was added for [GHSA-gv7w-rqvm-qjhr](https://github.com/advisories/GHSA-gv7w-rqvm-qjhr) (high), **withdrawn on 2026-06-17** for naming the wrong package: the flaw was in esbuild's Deno distribution, not the npm one. Verified withdrawn, `bun audit` no longer reports it at any level with the override gone.
  - What removing it costs: `drizzle-kit@0.31.10` still reaches the legacy `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` chain, which pins `esbuild ~0.18.20`, so the tree carries `0.18.20` beside the patched `0.25.12` and `0.28.1`. That copy is in range for [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) (**moderate**): esbuild's dev server answers any website's cross-origin request and returns the response. Affects `esbuild <=0.24.2`.
  - **Why that is acceptable:** the affected surface is `esbuild serve`, which nothing here starts. `drizzle-kit` uses the loader to read `drizzle.config.ts`, and `bun run dev` serves through Next and Hono. The advisory is moderate, so `bun audit --audit-level high` (the pre-push gate) stays green.
  - **Reinstate the override** if anything in the repo starts running esbuild's own dev server, or if this advisory is ever re-rated high.
  - `fumadocs-mdx@15.2.0` requires `^0.28.1` on its own and never needed the override; `drizzle-kit`'s direct range (`^0.25.4`) is clear too. The `@esbuild-kit/*` chain was the only thing it still held up.
- **`js-yaml` → `^4.3.1`** ([GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj), high). Held up for `cosmiconfig` (under `@commitlint/cli`), which declares `js-yaml: ^4.1.0`, a range that already admits the patched `4.3.1`, so the override only pinned the lockfile. Removing it and reinstalling keeps a single `js-yaml@4.3.2`, resolved by that range on its own, and `bun audit --audit-level high` reports no vulnerabilities: the recorded exit criterion, met. `js-yaml@5.x` stays out of reach under `^4.1.0`; do not reach for `bun update js-yaml`, which adds it as a direct dependency and leaves the transitive copy behind.
