---
name: codebase-map
description: "Orient in this repo: which file to edit for a change, how a change ripples across the stack, and how to search the code. Use at the start of a task in an unfamiliar area, or before a cross-cutting change."
source: local
---

# Codebase Map

One Bun + Turborepo monorepo: two deployable apps over shared packages. Imports use `@api/hono`, `@packages/*`, and the `@/` alias, never deep relative paths.

```
.generated/       # repo-root home for build-time generated assets (gitignored)
api/hono/         # backend (Hono): routers, middlewares, the AppType export
web/next/         # frontend (Next.js App Router): app/, components/, lib/, content/
packages/auth/    # Better Auth instance
packages/db/      # Drizzle schema + client
packages/env/     # type-safe env, one validated entry per consumer
packages/config/  # app data: site.ts (brand identity), console, limits, feature flags, upload presets
packages/files/   # where uploaded files are kept: S3, R2 or a folder, picked by env (files-sdk)
packages/scripts/ # every build, CI and repo script, in bun TypeScript (codegen, sync-config, sync-ignore, deps-manager, skills-manager, clean); never bundled
packages/shared/  # what both the API and the web app import: errors.ts, the error codes and the sentences both say
packages/tooling/ # the TypeScript base every tsconfig extends and the tsdown factory; never bundled
packages/cli/     # the zerostarter scaffolding CLI (canonical repo only; init strips it)
.tests/           # the whole suite, mirroring each subject's path; *.e2e.test.ts drive a running stack (a fork gets all but the starter's own)
```

Read `AGENTS.md` first for the rules; `curl "$(bunx portless get zerostarter)/llms-full.txt"` dumps the whole codebase as one context file.

## Where to edit for X

| Goal | Edit here | Then |
| --- | --- | --- |
| Add/change an API route | `bun run new route <name>` writes `api/hono/src/routers/<name>.ts`, its export from `routers/index.ts`, its mount in the `src/index.ts` `.route()` chain and its test; then edit the router | `api-endpoint` skill |
| Change the database schema | `packages/db/src/schema/<name>.ts` → `bun run sync` writes `schema/index.ts`; `auth.ts` is generated, see the row below | `db-migration` skill |
| Add/change a page | `bun run new page <name>` writes `web/next/src/app/(console)/console/<name>/page.tsx` (admin and above) and its entry in `web/next/src/lib/routes.ts`, then edit the page. Otherwise `web/next/src/app/`, route groups: `(marketing)` public, `(protected)` dashboard, `(console)` member and above, `(content)` docs+blog, `(llms.txt)` the plain-text mirrors. `typedRoutes` is on, so an `href` or `router.push` to a page that does not exist fails `bun run check-types` (the `design` skill's Internal links). A page under `(console)` or `(protected)` takes an entry in `web/next/src/lib/routes.ts` (its path, title, role, feature flag, and console nav group and icon), which the console nav and the e2e title check read; `.tests/web/next/src/lib/routes.test.ts` fails a page that does not await its entry's role gate or 404 when its feature is off, and in the canonical starter `.tests/conventions.test.ts` fails a page with no entry | - |
| Add/customize a UI component | `web/next/src/components/`: `ui/` is generated shadcn, don't hand-edit | `design`, `sync-shadcn` skills |
| Call the API from the web app | `web/next/src/lib/api/client.ts` (`apiClient`, `unwrap`) | - |
| Rebrand (name, description, logo, socials) | `packages/config/src/site.ts`, and the file its `logo` names, `web/next/src/app/icon.svg` | - |
| Add or read an env var | `packages/env/src/{api-hono,auth,db,files,web-next,web-next-client}.ts`; read via `@packages/env/*`, never `process.env`, and code the browser loads reads `@packages/env/web-next-client`, which holds no Zod. The root `.env` is loaded by `src/load-dotenv.ts`, which the server targets import and none of `web-next`, `web-next-client` and the package index does; a new server target imports `@/load-dotenv` first. The exception is a variable the hosting platform injects rather than you configuring (`FLY_APP_NAME`, `PORT`, `RAILWAY_PROJECT_ID`, `RENDER`, `VERCEL`, `VERCEL_ENV`, `VERCEL_GIT_COMMIT_*`): those are read from `process.env` at the point of use and belong in neither the schema nor `.env.example`. `web/next/src/lib/config.ts` also reads the server-only `INTERNAL_API_URL` from `process.env`, since the browser loads that file too | - |
| Configure auth (providers, cookies, hooks) | `packages/auth/src/index.ts` | - |
| Add or change an auth plugin, or a column on `user`/`session` | `packages/auth/src/schema.ts` (`additionalFields` for a column) → `bun run sync:auth-schema` regenerates `packages/db/src/schema/auth.ts` | `db-migration` skill |
| Add a data table | `bun run new data-table <name>` writes a console table over a table the schema already exports: `api/hono/src/routers/admin-<name>.ts`, the page, its `components/`, the Activity action and the route entry. By hand, colocate `data-columns.tsx` + `data-table.tsx` in the page's `components/` folder, composing `web/next/src/components/data-table.tsx` (reference: `(console)/console/(access)/users/`) | `design` skill |
| Add a kind of upload | a preset in `packages/config/src/files.ts`, then what it does in `api/hono/src/routers/files.ts`; where files are kept is `packages/files/src/index.ts` | - |
| Add a form | TanStack Form's `useForm`, with the form and the fields in `web/next/src/components/form/` (reference: `(protected)/dashboard/user/settings/components/name-form.tsx`) | `design` skill, Forms |
| Add a test | `.tests/<path of the file under test>.test.ts`; run the suite with `bun run test`, which gives each test 30 s (`--timeout 30000`). A test builds repo-root paths with `fromRoot` from `.tests/root.ts`, reaches the web app's packages with `web` from the same file, runs a script in the API's folder with `probe` from `.tests/probe.ts`, and renders a component in a page from `openDom` in `.tests/dom.ts`. An end-to-end test is `.tests/<path of the router or page it drives>.e2e.test.ts` on the `.tests/stack.ts` helper, with `openView` from `.tests/view.ts` where it needs a browser, run against a stack with `bun run test:e2e` | `docker-test` skill |
| Add a build or tooling script | `packages/scripts/src/<name>.ts`, with its deps on that package; a script that writes a generated file takes `syncFiles` from `lib/generated.ts` | - |
| Prove a route's JS size | `bun run build`, then `bun run first-load-js` prints each route's first-load JS (`packages/scripts/src/first-load-js.ts`); CI runs it with `--check` against `web/next/first-load.json`, which `--write "<reason>"` records | - |
| Add a shared library package | `bun run new package <name>` writes `packages/<name>/` (manifest, `tsdown.config.ts`, `src/index.ts`) and its test, then runs `bun run sync:config`; then `bun install` and fill it in | `add-package` skill |
| Change a `tsconfig.json`, or a package's type-check devDependencies or `check-types` | `packages/scripts/src/sync-config/template.json` for all, or the target's own patch beside it (`web-next.json`) → `bun run sync:config`; never the generated file | `add-package` skill |
| Add or remove an ignore rule | `.gitignore` alone → `bun run sync:ignore` writes `.dockerignore` from it (the pre-commit hook runs it when `.gitignore` is staged); never the generated file | `sync-ignore` skill |
| Gate by role | the ladder and every access decision live in `packages/auth/src/access.ts` (pure, unit-tested, imported as `@packages/auth/access`); `web/next/src/lib/auth/console.ts` gates the console's pages at member; `web/next/src/lib/auth/dashboard.ts` gates the dashboard at any session, awaited by the `(protected)` layout and by every page under it; a redirect and a `beforeFiles` rewrite in `web/next/next.config.ts` answer a request with no session cookie before either renders; `api/hono/src/middlewares/console.ts` requires admin for the whole console router via `requireConsoleRole` | - |
| Change the error/response shape | `api/hono/src/lib/error.ts` (the `{ error: { code, message } }` handler); the codes and the sentences that both sides say are in `packages/shared/src/errors.ts` | - |
| Change docs structure/sidebar | `web/next/docs.config.ts`, single source; `meta.json` is generated | - |
| Add a feature flag | one entry in `packages/config/src/features.ts` (key, `forkDefault`, `help`, `label`, `name`, `off`, `surface`), then `bun run sync` writes `site.ts`'s keys, the features docs, the CLI flag list and the README line; then gate the surface in code | - |

## Trace a feature across the stack

Types flow downhill, so a change ripples predictably:

```
packages/db/src/schema  →  api/hono/src/routers  →  api/hono/src/index.ts (AppType)  →  web/next/src/lib/api/client.ts  →  app / components
```

To add a field end to end: edit and migrate the schema, then select and return it in the router. Every `apiClient` call site is retyped automatically, and the compiler becomes your worklist of what still must change.

## Entry points (read these first)

- `api/hono/src/index.ts`, the `.route()` chain and `export type AppType`, the whole API shape in one file.
- `web/next/src/app/layout.tsx`, the web root.
- `packages/config/src/site.ts`, brand identity and injectable content.

## Fast find

```bash
rg -n "\.route\(" api/hono/src/index.ts               # every mounted router
rg -n "export const \w+Router" api/hono/src/routers   # every router definition
ls packages/db/src/schema                             # every schema file (tables)
rg -n "apiClient\." web/next/src                      # every API call site
rg -n "SOME_ENV_VAR" packages/env                     # where an env var is declared
ls .agents/skills                                     # every task skill available
```

## Then

Load the task skill (the table's right column); `dev` runs and restarts the stack, and concept docs live under `/docs`.
