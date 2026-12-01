# syntax=docker/dockerfile:1
FROM oven/bun:1.4.5-alpine AS base
WORKDIR /app

FROM base AS prepare
COPY . .
RUN bunx turbo prune @web/start --docker

FROM base AS builder
COPY --from=prepare /app/out/json/ .
RUN bun install --frozen-lockfile --ignore-scripts
COPY --from=prepare /app/out/full/ .
ENV INTERNAL_API_URL=http://api:4000
RUN --mount=type=secret,id=dotenv,target=/app/.env,required=true bunx turbo run build --filter=@web/start
RUN cp -r /app/web/start/.next/static /app/web/start/.next/standalone/web/start/.next/static
RUN cp -r /app/web/start/public /app/web/start/.next/standalone/web/start

FROM base AS runner
WORKDIR /app/web/start
COPY --from=builder --chown=bun:bun /app/web/start/.next/standalone /app
RUN mkdir -p .next && chown bun:bun .next

USER bun
CMD ["bun", "server.js"]
EXPOSE 3000
