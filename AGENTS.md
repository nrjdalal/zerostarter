# AGENTS.md

Guidance for AI coding agents working in this repository, a Bun monorepo: the `web/next` app, the `api/hono` service, and shared `packages/*` (auth, config, db, env, shared), with build-only tooling in `packages/scripts` and `packages/tooling`. The canonical starter also carries the `packages/cli` npm binary, which a fork does not take, and tests of its own beside the ones a fork gets in `.tests/`; this guide and every skill ship to a fork whole, rebranded to its name. Load the `codebase-map` skill when a task reaches an area you do not know, and load the task skill that fits (see [Skills](#skills)).

## Workflow

- ALWAYS: Do every change in its own git worktree, never on the primary checked-out branch. Create it under `.claude/worktrees/` (repo-root relative, one directory per worktree; never `/tmp`, home, or a sibling of the repo), and fork its branch from the latest `canary`: fetch first, then branch from `origin/canary` (`git fetch origin canary && git worktree add .claude/worktrees/<name> -b <branch> origin/canary`), so the change builds on current main.
- ALWAYS: Show the user a new or altered database schema and wait for their go before generating or applying a migration. Name the choices that are costly to reverse and stop; a shape is cheap to argue about and expensive to change once rows exist, and `canary` shares its database with production, so applying reaches production immediately. See the `db-migration` skill.
- ALWAYS: Point local database work at a disposable container (`bunx pglaunch -k`) set in the worktree's own `.env`, never the `POSTGRES_URL` that ships in the root `.env`. That one is the shared Neon database read by both `canary` and production, so a migration or a rename applied there reaches production immediately and under running code. Seed fake rows; real rows must never reach a screenshot or a PR. See the `db-migration` skill.
- ALWAYS: Keep documentation in sync with every change. Whenever code, structure, conventions, or tooling change, update the matching docs in the same change (e.g. `web/next/content/docs/`, `README.md`, the `llms.txt`/`llms-full.txt` context routes, skill docs under `.agents/skills/` and `.claude/skills/`, and these agent guides `AGENTS.md`/`CLAUDE.md`). See the `sync-docs` skill.
- ALWAYS: When code, a convention, a command, a path, or tooling changes, review the skills in `.agents/skills/` that touch it and update them in the same change, so every skill stays accurate and relevant. A skill that describes old behavior misleads every agent that loads it, which is worse than no skill. If a change makes a skill obsolete, remove it; if it reveals a gap, consider adding one.

## Code

- Whatever you build does its whole job with the least a person has to write: list what it must do first, then read what is already there, keep good defaults, let the few settings left say plainly what they do, and use pieces the community already knows before you write anything new.
- ALWAYS: Use `@/` for imports, if applicable.
- ALWAYS: Before you build anything, find how this codebase already does the same kind of thing (a form, a dialog, a table, a page, a data read, a route, a script) and build yours from that pattern and its shared pieces. When none exists, build the new one as the shared piece the next use imports. A change to a pattern changes it everywhere in the same PR, so the app keeps one way of doing each thing.
- ALWAYS: Put every test under the repo-root `.tests/` directory, mirroring the path of the file it covers (`api/hono/src/lib/sql.ts` is tested by `.tests/api/hono/src/lib/sql.test.ts`). One `bun run test` runs the suite; a package never carries its own `test/` directory or `test` script. That script builds `packages/*` first, because a test reaches a shared package through its `exports`, which point at `dist`, so on a fresh checkout an unbuilt package resolves to nothing. Only the shared packages are built, not the apps: a test imports app code by source path and never through `dist`. A new project gets every test the starter's `.gitpickignore` does not list, and the root script no-ops in a project that deletes `.tests/`. When you change a part, change its test too. In the starter, a new test therefore ships to every project: it reads a feature from `packages/config/src/site.ts` and registers that feature's end-to-end tests only while it is on (`if (features.waitlist)`), since a skipped one fails CI. List it in `.gitpickignore` when it needs a path a project lacks, holds a rule of the starter's own repo, or turns red on an owner's normal first step (a route, a page, a table, a font, a rename), as a rule on every file (`.tests/conventions.test.ts` holds those) or a check of how an owner's page looks does. `bun test` skips a dot folder when it scans, so the script names the suite as a path, `bun test ./.tests`; run one file the same way, `bun test ./.tests/<path>`, with the leading `./`. Each test gets 30 s, from the script's `--timeout 30000`, and a test names its own third-argument timeout only to run longer. The script runs the files in parallel (`--parallel`): one worker process per core, each file in a fresh global object, so a test takes a port of its own (`0`), a temp folder of its own (`tmpDir` from `.tests/tmp.ts`) and a database of its own, never a fixed one another file can hold at the same moment. A `.github/workflows` test lives under `.tests/github/workflows/`. An end-to-end test mirrors the router or page its requests hit and carries the `.e2e.test.ts` suffix (`api/hono/src/routers/admin.ts` is driven by `.tests/api/hono/src/routers/admin.e2e.test.ts`), imports the stack helper at `.tests/stack.ts`, drives the artifact over HTTP, or through `Bun.WebView` where it measures a page, without importing app source but the route table `web/next/src/lib/routes.ts`, which names the pages it visits, the time text in `web/next/src/lib/time.ts`, the limits in `packages/config/src/limits.ts` and the flags in `packages/config/src/site.ts` (the e2e job builds no package, so an app file an e2e test imports takes workspace packages as type-only imports), and skips itself when either of `E2E_API_URL` and `E2E_WEB_URL` is unset, which is how `bun run test` stays green without a stack; `bun run test:e2e` names the compose ports unless those variables say otherwise, refuses any host that is not local, and needs a local-stage stack (`NODE_ENV=local` with `AGENT_SIGNIN_ENABLED=true`) so the agent can sign in, with both OAuth credential pairs set to any value, the id and the secret of each, since a provider registers only when both halves are present and the providers snapshot lists all three.
- ALWAYS: Put every build or tooling script in `packages/scripts/src/`, as TypeScript run by Bun, and declare the dependencies it imports on that package. It is a real workspace package, so `turbo prune` carries it into the Docker build without an extra COPY.
- ALWAYS: Start each tool on the runtime `.tests/toolchain.test.ts` holds it to in the canonical starter, where each step that stays on Node has its reason. It also keeps retired formatters and linters out, and has CI lint through `bun run lint` alone. A tool that moves changes that test in the same PR, with its measured gain.
- ALWAYS: Prefer a Bun-native API when the file runs under Bun and one exists (`Bun.file`, `Bun.write`, `Bun.spawn`); otherwise use a Node built-in with the `node:` protocol prefix (`require("node:fs")`), never the bare specifier. Paths come from `pathe` (`import { join } from "pathe"`), which writes forward slashes on every OS, and oxlint refuses a `node:path` or `path` import with "use pathe". Code that runs under Node in any environment (the `packages/cli` npm binary in the canonical starter, `web/next`, where `next dev` runs under Node while Docker and Vercel serve it under Bun, and the shared `packages/env` and `packages/shared`) stays off `Bun.*`: `node:` built-ins, with paths through `pathe`. See the `runtime-apis` skill.
- ALWAYS: In new React code, reach for these five only in the case each one's link names:
  - `useEffect` is an escape hatch for syncing with an outside system: read state in render or on the server, and run a side effect in the event handler that causes it ([react.dev](https://react.dev/learn/you-might-not-need-an-effect)).
  - `useLayoutEffect` can hurt performance, so use `useEffect`, and keep `useLayoutEffect` for a layout read that must land before paint ([react.dev](https://react.dev/reference/react/useLayoutEffect)).
  - `useMemo` and `useCallback`: React Compiler memoizes for you (`reactCompiler: true` in `web/next/next.config.ts`), so keep them for precise control ([react.dev](https://react.dev/learn/react-compiler/introduction)).
  - Fetching data: use the framework's data fetching, on the server or in a route, in place of a fetch in an effect ([react.dev](https://react.dev/reference/react/useEffect)).
  - Reading an outside store: subscribe with `useSyncExternalStore` in place of an effect that copies it into state ([react.dev](https://react.dev/learn/you-might-not-need-an-effect)).
- ALWAYS: Keep enumerable lists alphabetical (A→Z), union/enum members, env-var schemas and their `runtimeEnv`/`turbo.json` mirrors, and the docs that list them (`bun run sync` writes `turbo.json`'s env lists and its `--check` fails on a key missing from `.env.example` or the env docs table), so the code and its docs stay in the same order. Use a meaningful order (flow, priority, required-then-optional) only where alphabetical would obscure intent. API response schemas are included, and they order by relevance first, then A→Z: where one key is what the response is about and the rest describe it, that key leads and the others sort after it (`users`, then `hasNextPage`, `page`, `perPage`, `total`). Everything else, a row's own fields included, follows the key groups in `.oxlintrc.jsonc`: `id`, the ids it points at, `title`, `name`, the rest A→Z, then the timestamps, and `bun run lint` holds it. Sorting the subject too would put it in a different position on every endpoint, which is the drift this rule exists to prevent. `bun run lint` holds JSON keys and lists of strings to plain A→Z through `packages/scripts/src/sort-check.ts` (`--fix` sorts them), and a list whose order means something takes an entry with its reason in `packages/scripts/src/sort-exceptions.json`. In a file that takes comments, a `// KEEP ORDER: <reason>` line right above the list, or a JSON object (or its key), excludes that one level instead, its children are still checked, and a plain comment excludes nothing.
- ALWAYS: Version every root `catalog` entry with a caret range (`^1.2.3`), never an exact pin or a tilde. `packages/scripts/src/deps-manager.ts` rewrites exact and tilde specs on `postinstall`, including specs it promotes into the catalog from a workspace dep, and reports the rest (wildcards, dist-tags, compound ranges) for a manual fix. There is no opt-out: no pin survives an install, so pinning deliberately means changing the rule in that script and recording why in `.github/notes/dependencies.md`.
- Comment only a one-line why that no name or type can carry, written on one line as `// WHY: <fact>` in uppercase, or `{/* WHY: <fact> */}` in JSX. `bun run lint` fails a file that holds more unmarked comment lines than on `canary`, or on the default branch of a project with no `canary`, and names each new one, and a decision that spans files goes in `.github/notes/adr/`. See the `delete-comment` skill.
- Keep comments on a single line; do not split one across multiple `//` lines or use multi-line `/* */` blocks. A licence text a copy must carry (Apache-2.0 section 4) is the one exception: keep it whole and unchanged, as one `/* */` block at the top of the copied file.
- State the fact itself in a comment or a doc, in place of an issue or PR number (`#123`, `owner/repo#123`), so the reader has the reason without opening GitHub. A history worth keeping goes in `.github/notes/`, and the changelog keeps its links. `bun run lint` fails on a number in any other comment or doc through `packages/scripts/src/check-citations.ts`.
- NEVER: Use em-dashes (the long dash, U+2014) in code, comments, docs, or copy. Regular hyphens are fine; for a pause or aside, use a comma, colon, or period.

## UI

- ALWAYS: Follow the `design` skill for UI, styling, and design decisions (it holds the canonical conventions). Update it in the same change when a convention changes.
- ALWAYS: For any frontend or UI change, verify it in a real browser with agent-browser before opening or updating a PR; drive the actual page or flow, do not rely on type-check and lint alone. Run the end-to-end flow when the change spans it or when asked. Capture screenshots and attach them to the PR with `gh pr comment --attach`. See the `ui-verify` skill.

## Commits

- Make atomic commits in the Conventional Commits format. See the `gh-commit` skill.
- NEVER: Include "Co-authored-by" in commit messages.

## Working notes

- Write audit reports (any kind) to `.github/notes/audits/` as dated files (`YYYY-MM-DD-<topic>.md`). Audits are transient working docs: delete one once its findings are fully addressed (shipped or consciously won't-fixed) so the directory does not accumulate stale records.
- Track planned, in-progress, and parked work in `.github/notes/plans/` (an index plus one file per item), not in dated audit files or scattered across issues; issues are the inbox, folded in and closed once captured.
- A fork starts both directories itself: the starter's own audits and plans do not ship.

## Logging in (agents)

Signs in as `LocalAgent` (`agent@local.host`). The route is gated: set `AGENT_SIGNIN_ENABLED=true` in `.env` first (it is off by default, so the route 404s without it and a deployed default env never exposes it). Then click **Login (agents)** in the dev UI, or use curl:

```bash
WEB=$(bunx portless get zerostarter); API=$(bunx portless get api.zerostarter)
curl -sS -c cookies.txt -X POST -H "Origin: $WEB" "$API/api/agents/sign-in-as"
curl -sS -b cookies.txt "$API/api/v1/user"
```

Local-only (needs `NODE_ENV=local` and `AGENT_SIGNIN_ENABLED=true`) and requires a trusted `Origin` header. See `api/hono/src/routers/agents.ts` if needed.

## Skills

Skills live in `.agents/skills` (symlinked to `.claude/skills` and `.github/skills`, so every agent tool reads the same files). Each is a `SKILL.md` with a `description` trigger and a literal procedure; only the description is scanned until a skill matches. Start with `codebase-map` to orient, then load the task skill that fits. **Custom** skills are maintained in this repo; **vendored** skills are copied verbatim from an upstream project (re-vendor to update, do not hand-edit).

**Custom**

<!-- skills:custom -->

| Skill                                                    | Description                                                                                                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [add-package](.agents/skills/add-package/SKILL.md)       | Add a new shared workspace package under packages/*.                                                                                                                                |
| [api-endpoint](.agents/skills/api-endpoint/SKILL.md)     | Add a typed Hono API endpoint or WebSocket route: router, OpenAPI docs, validation envelope, and RPC client wiring.                                                                 |
| [codebase-map](.agents/skills/codebase-map/SKILL.md)     | Orient in this repo: which file to edit for a change, how a change ripples across the stack, and how to search the code.                                                            |
| [db-migration](.agents/skills/db-migration/SKILL.md)     | Create and apply a Drizzle schema change.                                                                                                                                           |
| [delete-comment](.agents/skills/delete-comment/SKILL.md) | Delete code comments by category.                                                                                                                                                   |
| [design](.agents/skills/design/SKILL.md)                 | Follow and maintain the app's UI conventions.                                                                                                                                       |
| [dev](.agents/skills/dev/SKILL.md)                       | Start, restart, and verify the ZeroStarter dev stack. `bun run dev` serves portless named `.localhost` URLs (branch-prefixed in a worktree); resolve them with `bunx portless get`. |
| [docker-test](.agents/skills/docker-test/SKILL.md)       | Build and smoke-test the Docker images with docker compose, and run the golden end-to-end suite against them.                                                                       |
| [fonts](.agents/skills/fonts/SKILL.md)                   | Add, swap, or remove a self-hosted web font (latin variable woff2 from fontsource, localized via next/font/local).                                                                  |
| [gh-commit](.agents/skills/gh-commit/SKILL.md)           | Create atomic commits in the conventional format.                                                                                                                                   |
| [icebox](.agents/skills/icebox/SKILL.md)                 | Icebox a raised-but-undecided concern instead of forcing a plan-or-dismiss call: record it with no verdict so the context survives.                                                 |
| [release](.agents/skills/release/SKILL.md)               | Cut a production release by promoting canary to main.                                                                                                                               |
| [runtime-apis](.agents/skills/runtime-apis/SKILL.md)     | Prefer Bun-native APIs, else Node built-ins with the node: prefix, and paths through pathe.                                                                                         |
| [skills-manager](.agents/skills/skills-manager/SKILL.md) | Keep the AGENTS.md skills tables generated from skill descriptions, and understand how a fork syncs its skills from upstream.                                                       |
| [sync-deps](.agents/skills/sync-deps/SKILL.md)           | Refresh every dependency and version pin to its latest release (npm: at least 1 day old), run the dependency security audit, and maintain .github/notes/dependencies.md.            |
| [sync-docs](.agents/skills/sync-docs/SKILL.md)           | Sync docs and skills so they never drift from the code.                                                                                                                             |
| [sync-ignore](.agents/skills/sync-ignore/SKILL.md)       | Mirror .gitignore to .dockerignore.                                                                                                                                                 |
| [sync-shadcn](.agents/skills/sync-shadcn/SKILL.md)       | Run and reconcile the shadcn component sync (`bun run sync:shadcn`).                                                                                                                |
| [ui-verify](.agents/skills/ui-verify/SKILL.md)           | Verify a frontend or UI change in a real browser.                                                                                                                                   |

<!-- /skills:custom -->

**Vendored** (upstream, copied verbatim)

<!-- skills:vendored -->

| Skill                                                  | Description                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| [agent-browser](.agents/skills/agent-browser/SKILL.md) | Browser automation CLI for AI agents.                                                                                    |
| [portless](.agents/skills/portless/SKILL.md)           | Set up and use portless for named local dev server URLs (e.g. https://myapp.localhost instead of http://localhost:3000). |

<!-- /skills:vendored -->
