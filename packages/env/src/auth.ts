import { z } from "zod"

import "@/load-dotenv"
import { defineEnv } from "@/lib/define-env"
import { origins } from "@/lib/origins"
import { serverSecret } from "@/lib/polyfill"

export const env = defineEnv({
  runtime: origins.runtime,
  server: {
    ...origins.server,
    BETTER_AUTH_SECRET: serverSecret(z.string().min(1)),
    GITHUB_CLIENT_ID: z.string().min(1).optional(),
    GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    HONO_CLIENT_IP_HEADER: z
      .string()
      .trim()
      .regex(/^[\w-]+$/)
      .optional(),
    HONO_WEB_URL: z.url().optional(),
  },
})
