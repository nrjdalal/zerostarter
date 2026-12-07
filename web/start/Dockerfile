# syntax=docker/dockerfile:1
FROM oven/bun:1.4.5-alpine AS base
WORKDIR /app

FROM base AS prepare
COPY package.json .
RUN --mount=type=cache,target=/root/.bun/install/cache bun add -g "turbo@$(bun -p 'require("./package.json").catalog.turbo.replace(/^\^/, "")')"
COPY . .
RUN turbo prune @web/start --docker

FROM base AS builder
COPY --from=prepare /app/out/json/ .
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts
COPY --from=prepare /app/out/full/ .
RUN --mount=type=secret,id=dotenv,target=/app/.env,required=true --mount=type=cache,target=/app/.turbo/cache bunx turbo run build --filter=@web/start
RUN mkdir /app/web/start/dist/node_modules && cp -rL /app/node_modules/.bun/takumi-js@*/node_modules/. /app/node_modules/.bun/@takumi-rs+core@*/node_modules/. /app/web/start/dist/node_modules

FROM base AS runner
WORKDIR /app/web/start
COPY --from=builder --chown=bun:bun /app/web/start/dist dist
COPY --from=builder --chown=bun:bun /app/web/start/server.ts .

USER bun
CMD ["bun", "--no-install", "server.ts"]
EXPOSE 3000
