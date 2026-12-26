# Consolidate env into one schema with callable validation

- Status: idea (speculative); the shared-key part is done
- Links: 2026-07-12 architecture review (deep-module lens)

`packages/env/src/{api-hono,auth,db,files,web-next}.ts` are split by importer, not by variable. The four server slices now go through `lib/define-env.ts`, which builds `runtimeEnv` from the schema and adds `NODE_ENV`. `api-hono.ts` and `auth.ts` take `HONO_APP_URL` and `HONO_TRUSTED_ORIGINS` from `lib/origins.ts`, so those keys are declared once. Left: `web-next.ts` stays on `createEnv` and re-declares `NODE_ENV` (Next inlines its literal `process.env.NEXT_PUBLIC_*` reads), and `INTERNAL_API_URL` is validated as a URL in `web-next.ts` but read raw in `db.ts` to sniff Docker. All five slices still validate at import time, which is why `SKIP_ENV_VALIDATION` has to exist for builds and tests.

Candidate deepening, what is left: a per-consumer `pick` over one declaration, and replace import-time `createEnv` with a memoized `loadEnv()` so validation is callable (tests pass a fixture and the `lib/polyfill.ts` machinery can go); move the `localhost -> host.docker.internal` rewrite out of the env schema into `packages/db`.

Caveats: the per-app env split is a t3-env convention, and the env package's unused exports are intentional starter surface (a prior won't-fix). This targets the shared-key duplication and the import-time coupling, not the public surface. Speculative: the callable-validation part is the clear win left; confirm the seam should move before touching the split.
