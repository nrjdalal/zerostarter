# syntax=docker/dockerfile:1
FROM oven/bun:1.4.5-alpine AS base
WORKDIR /app

FROM base AS prepare
COPY package.json .
RUN --mount=type=cache,target=/root/.bun/install/cache bun add -g "turbo@$(bun -p 'require("./package.json").catalog.turbo.replace(/^\^/, "")')"
COPY . .
RUN turbo prune @web/next --docker

FROM base AS builder
COPY --from=prepare /app/out/json/ .
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts
COPY --from=prepare /app/out/full/ .
ENV INTERNAL_API_URL=http://api:4000
RUN --mount=type=secret,id=dotenv,target=/app/.env,required=true --mount=type=cache,target=/app/.turbo/cache --mount=type=cache,target=/app/web/next/.next/cache bunx turbo run build --filter=@web/next
RUN cp -r /app/web/next/.next/static /app/web/next/.next/standalone/web/next/.next/static
RUN cp -r /app/web/next/public /app/web/next/.next/standalone/web/next

FROM base AS runner
WORKDIR /app/web/next
COPY --from=builder --chown=bun:bun /app/web/next/.next/standalone /app
RUN mkdir -p .next && chown bun:bun .next

USER bun
CMD ["bun", "server.js"]
EXPOSE 3000
