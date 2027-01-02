---
name: docker-test
description: Build and smoke-test the Docker images with docker compose, and run the golden end-to-end suite against them. Use when touching a Dockerfile, the bundle build, compose config, or a *.e2e.test.ts.
source: local
---

# Docker Testing

Full stack, the same Dockerfiles prod ships:

```bash
docker compose build --no-cache && docker compose up
```

Scope to one service while iterating:

```bash
docker compose build --no-cache api && docker compose up -d api
curl -sf --retry 30 --retry-delay 1 --retry-connrefused http://localhost:4000/api/health
docker compose logs -f api
docker compose down
```

## Named URLs (portless)

Serve the images on named `.localhost` URLs off the portless proxy `bun run dev` uses (HTTP on `:1355`), with a cookie domain of their own, so a sign-in on the images never touches the dev stack's session. The URLs are baked at build, so point `.env` at them first:

```bash
sed -i.bak -e 's|^HONO_APP_URL=.*|HONO_APP_URL=http://api.zerostarter-docker.localhost:1355|' \
    -e 's|^HONO_TRUSTED_ORIGINS=.*|HONO_TRUSTED_ORIGINS=http://zerostarter-docker.localhost:1355|' \
    -e 's|^NEXT_PUBLIC_APP_URL=.*|NEXT_PUBLIC_APP_URL=http://zerostarter-docker.localhost:1355|' \
    -e 's|^NEXT_PUBLIC_API_URL=.*|NEXT_PUBLIC_API_URL=http://api.zerostarter-docker.localhost:1355|' \
    .env
docker compose build --no-cache && docker compose up -d
export PORTLESS_HTTPS=0 PORTLESS_PORT=1355 PORTLESS_SYNC_HOSTS=0
bunx portless proxy start   # an alias does not start the proxy; this says "already running" beside a dev stack
bunx portless alias zerostarter-docker 3000
bunx portless alias api.zerostarter-docker 4000
curl -sf http://api.zerostarter-docker.localhost:1355/api/health
```

Done when the health curl prints `"message":"ok"` and `http://zerostarter-docker.localhost:1355/` returns `200`. Tear down with `bunx portless alias --remove zerostarter-docker`, the same for `api.zerostarter-docker`, then `docker compose down`.

## .env

- **Where it comes from.** The build reads `.env` as a BuildKit secret (compose wires `secrets: dotenv` from `./.env`; a plain build passes `--secret id=dotenv,src=.env`) and validates it in full; `up` loads it via `env_file: .env`. The secret mounts only during the build RUN and never lands in a layer. A missing `.env` fails fast: compose reports "secret file not found", docker build "secret not provided"; invalid runtime env crashes the container loudly at boot.
- **Smoke build vs deploy image.** A clean checkout has no real `.env`, so give a smoke build a dummy from `.env.example` with the required blanks filled:

  ```bash
  sed -e 's|^BETTER_AUTH_SECRET=$|BETTER_AUTH_SECRET=dummy|' \
      -e 's|^GITHUB_CLIENT_ID=$|GITHUB_CLIENT_ID=dummy|' \
      -e 's|^GITHUB_CLIENT_SECRET=$|GITHUB_CLIENT_SECRET=dummy|' \
      -e 's|^GOOGLE_CLIENT_ID=$|GOOGLE_CLIENT_ID=dummy|' \
      -e 's|^GOOGLE_CLIENT_SECRET=$|GOOGLE_CLIENT_SECRET=dummy|' \
      -e 's|^POSTGRES_URL=$|POSTGRES_URL=postgres://dummy:dummy@localhost:5432/dummy|' \
      -e 's|^AGENT_SIGNIN_ENABLED=$|AGENT_SIGNIN_ENABLED=true|' \
      .env.example > .env
  ```

  Empty optionals (e.g. `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=`) pass via `emptyStringAsUndefined`. A smoke build is disposable: Next inlines `NEXT_PUBLIC_*` into the bundle at build, so a dummy-built web image carries dummy URLs forever. Deploy images build with the real `.env`.
- **`--no-cache` after any `.env` edit.** Secret contents are not part of BuildKit's cache key, so a plain rebuild reuses the cached build RUN and silently ships stale baked values (web's `NEXT_PUBLIC_*`).
- **`--no-cache` skips turbo's cache too.** A `--no-cache` build does not read the `--mount=type=cache` folders, so its build RUN starts from an empty `/app/.turbo/cache` and never tests a turbo replay. To check a replay, add an `ARG` turbo does not hash (e.g. `ARG BUST`) just before the build RUN in a scratch checkout, rebuild with a new `--build-arg BUST=<n>` and no `--no-cache`, and read turbo's line: a full replay prints `Cached: N cached, N total` with `FULL TURBO`.
- **Skip `SKIP_ENV_VALIDATION`.** Build and runtime both load a real `.env`, so both validate real values. The flag no longer bypasses validation anyway: it only substitutes shape-valid dummies for *missing* required vars while zod defaults and transforms still run (`HONO_PORT` defaults to 4000, `HONO_TRUSTED_ORIGINS` parses to an array). Reserve it for CI, which genuinely lacks a `.env`. The web deploy uses the narrower `SKIP_ENV_VALIDATION_SERVER`, which dummies only server secrets while still validating the `NEXT_PUBLIC_*` it inlines.
- **`NODE_ENV` is read at runtime.** The API bundle is built with `bun build --env disable`, so bun does not bake `process.env.NODE_ENV` from the build shell, where `.env` is never sourced and the value would always be "development". What `up` loads from `.env` wins: `/api/health` reports it as `environment`, and `NODE_ENV=local` with `AGENT_SIGNIN_ENABLED=true` mounts the agent sign-in inside the container.
- **Database.** Without a reachable `POSTGRES_URL`, DB-backed routes (e.g. `/api/v1/user`) return 500 while `/api/health` stays green. The end-to-end suite below needs one: a disposable container (`bunx pglaunch -k`), written into `.env` as `host.docker.internal:<port>` so the containers reach it, and migrated first with `POSTGRES_URL=<the localhost form> bun run db:migrate`.
- **Direct `docker run --env-file`** does not strip inline comments: `HONO_RATE_LIMIT=60 # note` arrives as `"60 # note"`, coerces to NaN, and validation rejects it. Compose's parser strips them; for `docker run`, sanitize first: `sed 's/ #.*//' .env > .env.docker`.
- **Ports** `4000` and `3000` collide with a `PORTLESS=0 bun run dev` stack (a default portless stack takes a random port in 4000-4999, so it can also hold `4000`); for side-by-side testing bump the compose mappings (e.g. `14000:4000`) in a scratch checkout.

## Self-containment check (catches runtime auto-install)

The api runner ships only `bundle/`, so the bundle must resolve every import with no `node_modules`. When one is missing, Bun's runtime auto-install fetches it from npm, so a container that "works" online may be downloading packages at cold start or on a later request. The image runs `bun --no-install`, which turns that off: a missing import fails at once instead. Two probes prove both halves, offline:

```bash
# its own database host and origin: the end-to-end .env's host.docker.internal stalls every database call about 5 s with no network (sign-in measured 5.1 s, against 0.04 s for localhost), and a named-URL origin refuses the probe's sign-in before the import it tests
sed -e 's/ #.*//' -e 's|^HONO_TRUSTED_ORIGINS=.*|HONO_TRUSTED_ORIGINS=http://localhost:3000|' -e 's|^POSTGRES_URL=.*|POSTGRES_URL=postgres://dummy:dummy@localhost:5432/dummy|' .env > .env.docker
docker run -d --name t-offline --network=none --env-file .env.docker <image>
docker exec t-offline sh -c 'for i in $(seq 1 30); do wget -qO- http://localhost:4000/api/health && exit 0; sleep 1; done; exit 1'
docker logs t-offline        # on failure: "Cannot find package 'X'" = an import the bundle needs and does not carry
# the first sign-in is where Better Auth reaches for its optional telemetry import; it answers with the database error here (nothing is reachable), and it must answer at once
time docker exec t-offline sh -c 'wget -qO- --post-data=x --header="Origin: http://localhost:3000" http://localhost:4000/api/agents/sign-in-as; echo'
docker diff t-offline | grep .bun/install/cache   # must print nothing
docker rm -f t-offline
```

Health alone proves nothing about sign-in: the telemetry import fires on the first Better Auth call, not at boot. Before `--no-install`, this container fetched `@opentelemetry/api` (some 640 files) on that call whenever it had a network, and stalled on it when it did not. Run the same `docker diff` on the online container after the golden suite; entries under `.bun/install/cache` mean a runtime install got past the flag (history: `--external hono` in the bundle build fetched hono from npm at cold start).

## Pruned files check (web image, catches silent re-bloat)

The web build prunes the unused libc stack from standalone (libc is auto-detected at build; an alpine base means musl), and Next's `capsize-font-metrics.json`, which only a build reads. Store-layout or dep-rename drift regresses it back into bloat silently, so assert after any web image build:

```bash
docker run --rm --entrypoint sh zerostarter-web -c \
  'find /app/node_modules \( -name "*linux-*-gnu*" -o -name "*sharp-linux-*" -o -name "*libvips-linux-*" -o -name "capsize-font-metrics.json" \) ! -type l | grep . && echo "FAIL: pruned files shipped" && exit 1; echo OK'
```

Expect `OK`. `! -type l` skips dangling glibc-named symlinks (expected leftovers); only real files count. Any hit means the excludes in `web/next/next.config.ts` stopped matching, so fix the patterns, never delete the assertion.

## End-to-end golden suite

With the stack up on a fresh disposable database, run every `*.e2e.test.ts` under `.tests/` against it:

```bash
E2E_POSTGRES_URL=postgres://postgres:postgres@localhost:<port>/postgres bun run test:e2e
```

`E2E_API_URL` and `E2E_WEB_URL` default to the compose ports; on the named URLs, set them to `http://api.zerostarter-docker.localhost:1355` and `http://zerostarter-docker.localhost:1355`. The suite signs in as `LocalAgent` and asserts the stage is `local` (so `.env` needs `NODE_ENV=local` and `AGENT_SIGNIN_ENABLED=true`, plus both OAuth credential pairs set, the id and the secret of each, which the dummy `.env` above already does: left blank, the providers endpoint lists only `agent` and its snapshot fails; it is a suite for a local-stage stack, never a deployed one, and a URL whose host is not local is refused at load), drives the organization plugin, the console routes, the waitlist and the web pages, and snapshots every contract response after normalizing ids, timestamps and the build version. A snapshot mismatch is a contract change: review it, then `bun run test:e2e --update-snapshots`. `E2E_POSTGRES_URL` is what lets the suite seed and remove the accounts the role and ban flows act on, and it refuses any host that is not local and any database holding an account beyond the agent and the seeds, so neither the shared database nor a populated local one can be seeded by mistake; the stack's own `POSTGRES_URL` must be disposable for the same reason, since the suite writes through the API. The same variable runs the test of a later Google sign-in (`.tests/packages/auth/src/google-name.e2e.test.ts`), which builds `packages/*`, and makes and drops a database of its own on that server. Done when it prints 0 fail twice in a row: the second run proves the goldens are deterministic and that a run removes what it created (its organization, rules, signups, seeded accounts and sessions; the audit log keeps its rows by design, and the goldens read only the entries a run adds).

Some of the tests drive pages through `Bun.WebView`, so the machine needs an installed Chrome or Chromium, or `BUN_CHROME_PATH` naming one. `Chrome process closed the pipe` means the browser exited at its start; on Ubuntu 23.10 and later an unpacked Chromium does so because it gets no sandbox, and an installed Chrome does not.

In a browser against the images the **Login (agents)** button is absent: its guard is Next's build-time `NODE_ENV`, so a production build compiles it out. Submit the same form it posts from the page's console, and the 302 lands on the dashboard with the session (cookies on `localhost` do not isolate by port; on the named URLs, post to `http://api.zerostarter-docker.localhost:1355` instead):

```js
document.body.appendChild(Object.assign(document.createElement("form"), { method: "POST", action: "http://localhost:4000/api/agents/sign-in-as" })).submit()
```

### In CI

The `auto-e2e` workflow runs this recipe on every pull request into `canary` or `main` and on each push to `canary` (the `canary` to `main` pull request skips it where that push already ran it), through `.github/docker-compose.e2e.yml` and `packages/scripts/src/e2e-env.ts`. It runs in one shard on one compose stack, whose check is `auto-e2e-result`. With the repository variable `E2E_SHARDS` set to `[1,2]` it runs in two, `auto-e2e-result (1/2)` and `auto-e2e-result (2/2)`. Reproduce one shard locally in a scratch checkout with the workflow's commands.

## Notes

- Start the daemon if needed: `open -a Docker`, then poll `docker info` until ready.
- `.dockerignore` excludes real `.env*` from the build context (only `.env.example` enters), so the context itself carries no secret.
