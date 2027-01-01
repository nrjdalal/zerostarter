import { env } from "@packages/env/api-hono"
import type { Context } from "hono"

import { ApiError } from "@/lib/error"

export const trustedOrigin = (c: Context): string => {
  const origin = c.req.header("origin")
  if (!origin) throw new ApiError(403, "FORBIDDEN", "missing Origin header")
  if (!env.HONO_TRUSTED_ORIGINS.includes(origin)) {
    throw new ApiError(403, "FORBIDDEN", "untrusted Origin")
  }
  return origin
}
