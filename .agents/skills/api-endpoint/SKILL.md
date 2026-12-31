---
name: api-endpoint
description: "Add a typed Hono API endpoint or WebSocket route: router, OpenAPI docs, validation envelope, and RPC client wiring. Use when adding or modifying routes in api/hono."
source: local
---

# API Endpoint

Every response is an envelope: `{ data }` on success, `{ error: { code, message } }` on failure. Never hand-build the failure envelope, throw `ApiError` and let `errorHandler` (`api/hono/src/lib/error.ts`) shape it in ONE place. A person reads an `ApiError`'s message as it is, so write one short sentence of 48 characters or fewer, with no path, constant or code in it; any other error answers with a sentence from `MESSAGES` there, and its own words go to the log through `logError` from `@packages/db`. The codes are `ERROR_CODES` in `packages/shared/src/errors.ts`, which also exports each sentence that the API answers with and the web also says by itself, each from a file of its own in `src/errors/`, since a page loads a file whole. OpenAPI comes from `hono-openapi`, end-to-end types from Hono RPC. The reference routers are `api/hono/src/routers/waitlist.ts` (public, body-validated POST) and `api/hono/src/routers/v1.ts` (auth-gated).

## 1. Create the router

Start a top-level router with `bun run new route <name>`, `<name>` in kebab-case. It writes `api/hono/src/routers/<name>.ts` with one public `GET /`, its export from `routers/index.ts`, its mount in the `src/index.ts` chain and its test at `.tests/api/hono/src/routers/<name>.test.ts`, each list kept A to Z, so step 2 is already done. Then edit the router and its test into the routes you need, in this shape (`api/hono/src/routers/<name>.ts`):

```ts
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { Hono } from "hono"
import { z } from "zod"

import { route } from "@/lib/route"

const bodySchema = z.object({
  // z.string().trim().pipe(...) for user-supplied strings
  email: z.string().trim().pipe(z.email().max(MAX_EMAIL_LENGTH)).meta({ example: "you@example.com" }),
})

export const exampleRouter = new Hono().post(
  "/",
  ...route({
    description: "...",
    json: bodySchema,
    ok: z.object({ message: z.string().meta({ example: "ok" }) }),
    tags: ["Example"],
  }),
  async (c) => {
    const body = c.req.valid("json")
    return c.json({ data: { message: "ok" } })
  },
)
```

- Validate with `validated(target, schema)` from `@/lib/error`, never `hono-openapi`'s `validator` with a hook of its own: it wraps that `validator`, which also writes the route's query params and body into the OpenAPI spec, and throws the one 400 `VALIDATION_ERROR` ("Some details are wrong.", with the failing fields in `issues`). An email field caps at the shared `MAX_EMAIL_LENGTH`.
- Give every request and response field a `.meta({ example })`, and a timestamp `isoTimestamp(example)` from `@/lib/schema`. `.tests/api/hono/src/index.test.ts` checks that a validated route shows its params and body in the spec. In the canonical starter, `openapi.test.ts` beside it also checks that every route under `/api` has a spec entry (or a reason on its short list), and that every field carries an example.
- Gate a route on a feature flag, or on a check read per request, with `.use(requireFeature(...))` from `@/middlewares`: it answers 404 while the gate is off and keeps the route mounted.
- `route()` (`@/lib/route`) declares the docs and the request validation in one call: `ok` is the 200 body's `data`, `json` and `query` each add a `validated(...)` and the 400 response, `sample` is a hand-written sample for a route that keeps its own text (other example values, or a wrapped call), and `errors` names the rest (`"auth"` 401 and `"forbidden"` 403 behind `authMiddleware`, `"notFound"` 404, `"conflict"` 409, `"tooLarge"` 413, and `"validation"` 400 for a route that calls `validated(...)` itself). 429 and 500 are added globally in `index.ts`, so never per route. Spread it before the handler, as `...route({...})`.
- A `hono/client` code sample is written for every operation from its path, method and the examples on its query parameters and required body fields (`addCodeSamples` in `@/lib/api-reference`), so a route writes none unless it passes `sample`.
- Auth-protected routes go in `v1.ts`, behind `authMiddleware` from `@/middlewares` with `Variables: Session` so `c.get("session")`/`c.get("user")` are typed. A public route gets its own router, and so does a path that has both, as `files.ts` does: its public routes stand above `.use(authMiddleware)`.
- `bun run new data-table <name>` writes the list and the set remove of a console table over an existing db table, as its own `routers/admin-<name>.ts` mounted at `/admin/<name>` in `v1.ts`. Its collection is named `rows`; rename it for what it holds.
- Console routes go in `routers/admin.ts`, mounted at `/admin` inside `v1.ts` behind the console gate (stacked after `authMiddleware`). Every route there is a console surface for admins, whether that is who reaches the console, the rules that let them, the trail of those changes, or the waitlist, so the router mounts `consoleAdminMiddleware` and requires admin throughout. That middleware is one instance of `requireConsoleRole(minimum)`, the factory to call if a surface ever wants a lower rung. It re-reads the session with `disableCookieCache: true` and also refuses a banned user, so a demotion or ban lands on the next request; never gate on the cached session's role.
- A route the browser calls with a method other than GET or POST needs that method in the `cors()` `allowMethods` list in `index.ts`, and in the OpenAPI `defaultOptions` beside it, or the preflight fails and the request never leaves the page while its 429 and 500 go undocumented. curl will not catch the preflight.
- Reference for a list endpoint: the users list route in `routers/admin.ts` (whitelisted `sort` union with nullable columns coalesced, `LIKE` wildcards escaped, an `asc(user.id)` tiebreaker, `page`/`perPage` batching answered with `pagingFields`, and an explicit NULLS LAST where a sortable column is nullable).

## 2. Wire it

`bun run new route` wires a top-level router itself; wire a child router, or one written by hand, this way:

- Export the router from `api/hono/src/routers/index.ts`.
- Mount it with `.route("/<name>", exampleRouter)` in `api/hono/src/index.ts`, inside the `routes` chain before the openapi/docs handlers, or RPC types will not include it. A child router is mounted by its parent instead (`adminRouter` in `v1.ts`). In the canonical starter, `.tests/conventions.test.ts` fails on a top-level `routers/<name>.ts` whose router (`teamNotesRouter` for `team-notes.ts`) is mounted in neither place.

## 3. Restart the stack and test

`bun --hot` will NOT see a new file, so restart the stack (see the `dev` skill), then:

```bash
WEB=$(bunx portless get zerostarter); API=$(bunx portless get api.zerostarter)
curl -sS -X POST -H "Content-Type: application/json" -H "Origin: $WEB" \
  -d '{"email":"you@example.com"}' "$API/api/<name>"
```

Done when valid input returns `{ data }`, invalid returns the `VALIDATION_ERROR` envelope, and `/api/docs` lists the route.

## 4. Consume from the web app

```ts
import { apiClient, unwrap } from "@/lib/api/client"
const { data, error } = await unwrap(apiClient.<name>.$post({ json: { ... } }))
```

A client component reading REST data uses TanStack Query (see `components/common/access-dialog.tsx`), and its `queryFn` throws `unwrap`'s `error` as it is, since its `status` decides whether the read is sent again.

## A route that returns a list

Spread `listQueryShape` into an admin list's query schema, `pagingFields` into the response schema and `paging({ page, perPage, total })` into the payload, all from `api/hono/src/lib/paging.ts`, so every list answers the same four fields beside its collection and the end signal is computed once. The collection is named for what it holds (`users`, `events`, `rules`), not `data` or `items`, and comes first, with the paging fields sorted after it: relevance, then A→Z, as AGENTS.md states it.

## A route that acts on a set

When a route acts on rows the caller picked rather than on one resource, use `api/hono/src/lib/batch.ts` rather than inventing a shape:

```ts
import { batchInput, batchResponseSchema, refused, uniqueIds } from "@/lib/batch"
import type { BatchOutcome } from "@/lib/batch"

const inputSchema = batchInput({ banned: z.boolean() })   // adds a capped, non-empty ids array
```

- **Ids go in the body, never in the path.** A path parameter names a resource; a set the caller assembled is not one. A single row is a set of one, so there is no second route beside the set route, and no second copy of the guard, transaction and outcome shape to keep in step.
- **Answer 200 with a per-id outcome** (`batchResponseSchema`), never 207: the envelope is uniform, and a `2xx` reads the same to `unwrap` either way. An `{ error }` from a set route still means nothing happened.
- **Refuse per row, throw for the request.** A guard saying no about one target is `refused(id, "FORBIDDEN", message)` pushed onto the results; a bad body or a failed gate is still `throw new ApiError(...)`.
- **One transaction for the set**, and run the ids through `uniqueIds` so a repeat cannot be acted on twice.
- **Guards that count** (the last owner, for example) must count once under the lock and stay in step as the loop passes each row, since a set can hold several rows the single-row guard would each judge in isolation.

- **Drop the by-id error responses.** A set route has no `notFoundErrorResponses` or `conflictErrorResponses`: those arrive per row inside `{ data }`, so listing them in `responses` would document statuses the route never returns.
- **Write and record once for the set.** After the loop, write the ids that pass with one `update ... where id in (...)`, and their events with one `recordActivity`, which takes an array.

Two rules the routes depend on and a reader will not guess:

- **Check in sorted id order, answer in the order asked** (`answerFor`), so a guard that counts always refuses the same row of one set. On a set over accounts, the write after the loop needs no order, since the lock below already holds every row.
- **Lock the guard's rows, the actor and the targets in one statement, in id order**, on every set over accounts. The owner lock is the live example: `lockTargets` locks every owner, the acting admin and every target in one `select ... order by id for update`, so every set takes its locks in one global order. Owners locked in a statement of their own deadlocked two sets when an account was made an owner between their locks, and an actor left out deadlocked when its activity row key-shared the actor's row.

Both helpers are unit-tested from `.tests/api/hono/src/lib/`. A test there can import a module that imports `zod`, but cannot import `zod` itself, so pin the parts that do not need it and leave a route's own extra fields to the route.

On the web, `runBatched` in `web/next/src/lib/api/bulk.ts` sends the selection, splitting it at `MAX_BATCH` (from `@packages/config/console`, shared so both sides read one number) and folding each answer with `foldBatch`; `describeBulk` and `toastBulk` work off the resulting counts, and `useBulkAction` wraps the confirm, the mutation, the selection reset and the toast for a table. See [API Conventions](https://zerostarter.dev/docs/manage/api-conventions) for the contract itself.

## WebSocket routes

For a live server-to-client stream instead of polling, upgrade a `GET` with `upgradeWebSocket` (`api/hono/src/index.ts`). The socket owner differs by host: on Bun (local, Docker) it is `@hono/bun` with the shared `websocket` handler next to `fetch` in the `Bun.serve()` export; on Vercel it is the Node adapter (`@hono/node-server` + `ws`) exporting the http server unlistened (Vercel hangs a function whose server already listens), the setup Vercel documents for Hono. That host branching (adapter + server export) lives in `@/lib/server`, picked at boot from `process.env.VERCEL`, so a new WS route just imports `upgradeWebSocket` from there and registers. `/api/health/ws` is the reference: a snapshot on connect, then a heartbeat every 5s.

- The typed client reaches it with `apiClient.health.ws.$ws()`, a standard `WebSocket` pointed at the API base (`http` becomes `ws`).
- Frames are not RPC-typed: `ws.send()` takes a raw string and `$ws()` returns a plain `WebSocket`. Parse defensively and read only the fields you need; do not hand-maintain a shared payload type RPC cannot derive.
- `@/lib/server` casts the Node adapter's `upgradeWebSocket` to the Bun type, so server-side the handler's `ws` (WSContext) is typed as Bun's regardless of host. That is sound for `send`/`close`, but a route reaching into host-specific context (e.g. `ws.raw`) type-checks green yet can diverge at runtime on Vercel. Stick to the common surface (`send`, `close`) or branch per host.
- Keep a `describeRoute` so the upgrade lists in Scalar as a `101`, and describe the frame shape in the route `description`, since OpenAPI cannot schema-type WS frames and there is no `{ data }`/`{ error }` envelope.
- The handshake skips `cors()` (browsers do not apply CORS to WebSockets) and `$ws()` sends no credentials, so gate a sensitive route on the `Origin` header or a token inside the handler, not the allowlist. `/api/health/ws` serves public data, so it does not.
- `bun --hot` picks up edits to an existing `index.ts` route, but restart the stack if the `upgradeWebSocket` is not yet wired into the exported server.

Reference client: `components/marketing/api-status.tsx`. REST `/api/health` is the always-honest baseline, polled whenever no frame is live; the socket overlays a live pulse and reconnects with capped backoff, so a cold start or transient blip (Vercel closes a connection at the function's max duration) degrades to the REST-polled state instead of a broken badge. A hidden tab closes its socket, and opens one at once when it is shown again.
