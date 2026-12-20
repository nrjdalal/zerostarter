# syntax=docker/dockerfile:1
FROM oven/bun:1.5.0-alpine AS base
WORKDIR /app

FROM base AS prepare
COPY package.json .
RUN --mount=type=cache,target=/root/.bun/install/cache bun add -g "turbo@$(bun -p 'require("./package.json").catalog.turbo.replace(/^\^/, "")')"
COPY . .
RUN turbo prune @api/hono --docker

FROM base AS builder
COPY --from=prepare /app/out/json/ .
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts
COPY --from=prepare /app/out/full/ .
RUN --mount=type=secret,id=dotenv,target=/app/.env,required=true --mount=type=cache,target=/app/.turbo/cache bunx turbo run build --filter=@api/hono

# sharp is native, so the bundle imports it and the image installs it beside the bundle, at the catalog's version
FROM base AS sharp
COPY package.json /tmp/
RUN --mount=type=cache,target=/root/.bun/install/cache bun add "sharp@$(bun -p 'require("/tmp/package.json").catalog.sharp.replace(/^\^/, "")')"

FROM base AS runner
WORKDIR /app/api/hono
COPY --from=builder --chown=bun:bun /app/api/hono/bundle ./bundle
COPY --from=sharp --chown=bun:bun /app/node_modules ./node_modules

# local-stage uploads land here when no bucket is set
RUN mkdir /app/.uploads && chown bun:bun /app/.uploads

USER bun
# node_modules holds sharp alone, so any other bare specifier the bundle still carries (Better Auth's optional telemetry import, and zod-to-json-schema, which the OpenAPI schema converter tries to load) would make Bun fetch it from npm at runtime; with auto-install off it fails at once and the guarded import falls back
CMD ["bun", "--no-install", "bundle/index.mjs"]
EXPOSE 4000
