# One typed API envelope and a defineRoute helper

- Status: in progress. Move 2 shipped as `route()` and `spec()` in `@packages/api`: `route()` wraps `{ data }` and documents the statuses its `errors` list names, `spec()` writes each code sample from the path and method and drops the WS upgrade's 429/500. The validator stays its own `validated(...)` argument, so the RPC types hold. Move 1 shipped as `@packages/api/client`: `ErrorBody` types both `jsonError` on the server and `unwrap`'s error on the web, so both sides type-check against one contract. The optional follow-on is what is left.
- Links: 2026-07-12 architecture review (deep-module lens); PR #535 (envelope design)

The `{ data, error }` envelope is emitted server-side (`api/hono/src/lib/error.ts`) and re-derived client-side by shape-sniffing (`web/next/src/lib/api/client.ts` string-matches `"data" in body`), joined only by prose comments; only `ErrorCode` is actually shared, so a server rename degrades silently to `UNKNOWN_ERROR`. Separately, every documented route hand-writes the same ~30-line `describeRoute` scaffold (the `z.object({ data })` wrapper, the `200/OK` content block, the `x-codeSamples`), and the auth/validation error responses are attached by a per-route spread that nothing forces to match the runtime behaviour.

Two moves:

1. Export an `Envelope<T>` (and error-envelope) type from `error.ts` and import it into `client.ts` so both adapters type-check against one contract instead of a comment.
2. Add a `defineRoute(method, path, io, handler)` helper that wraps `{ data }`, mounts the validator (throwing `ApiError`), and auto-attaches `validationErrorResponses`/`authErrorResponses` from the presence of input/auth. Collapses the describeRoute blocks in `index.ts`, `waitlist.ts`, and `v1.ts` to ~8 lines each, and makes it impossible to mount auth/validation without documenting 401/400.

Because the helper owns which error responses a route documents, it also takes over the WS upgrade route's 429/500, which `index.ts` drops from the spec by hand today. Keep the deliberate `{ data, error }` unwrap from PR #535 (this deepens the type contract and collapses boilerplate, it does not replace the unwrap). Optional follow-on: fold the three auth-client seams (`unwrap`, the hand-fetch in `lib/auth/index.ts`, the raw form action in `access-dialog.tsx`) toward the one typed client. Medium-large effort.
