import { z } from "zod"

import "@/load-dotenv"
import { defineEnv } from "@/lib/define-env"
import { origins } from "@/lib/origins"

export const env = defineEnv({
  runtime: origins.runtime,
  server: {
    ...origins.server,
    AGENT_SIGNIN_ENABLED: z.stringbool().default(false),
    CRON_SECRET: z.string().min(16, "CRON_SECRET needs 16 characters or more").optional(),
    HONO_PORT: z.coerce.number().default(4000),
    HONO_RATE_LIMIT: z.coerce.number().default(60),
    HONO_RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
    HOST: z.string().optional(),
  },
})
