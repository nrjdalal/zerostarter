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

FROM base AS compiler
WORKDIR /app/api/hono
COPY --from=builder /app/api/hono/bundle ./bundle
RUN bun compile bundle/index.mjs --outfile server

FROM alpine:3.24 AS runner
RUN apk add --no-cache libgcc libstdc++
WORKDIR /app/api/hono
COPY --from=compiler --chown=1000:1000 /app/api/hono/server ./server

USER 1000:1000
CMD ["./server"]
EXPOSE 4000
