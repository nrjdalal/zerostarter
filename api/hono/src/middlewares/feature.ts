import { features } from "@packages/config/site"
import type { Feature } from "@packages/config/site"
import type { MiddlewareHandler } from "hono"

// 404 a route when its feature flag, or a gate read on each request, is off. Apply with .use() so the route stays mounted (AppType is unchanged) and a fork can flip the flag on later without a code change.
export const requireFeature =
  (gate: Feature | (() => boolean)): MiddlewareHandler =>
  async (c, next) => {
    if (!(typeof gate === "function" ? gate() : features[gate])) return c.notFound()
    await next()
  }
