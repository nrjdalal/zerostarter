import { timingSafeEqual } from "node:crypto"

import { env } from "@packages/env/api-hono"
import type { MiddlewareHandler } from "hono"

import { ApiError } from "@/lib/error"

// WHY: a Vercel schedule sends `Authorization: Bearer <CRON_SECRET>`, and scheduleJobs sends the same, so the jobs stay off, 404, until the secret is set.
export const requireCronSecret: MiddlewareHandler = async (c, next) => {
  if (!env.CRON_SECRET) return c.notFound()
  const sent = Buffer.from(c.req.header("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`)
  if (sent.length !== expected.length || !timingSafeEqual(sent, expected)) {
    throw new ApiError(401, "UNAUTHORIZED", "Unauthorized")
  }
  await next()
}
