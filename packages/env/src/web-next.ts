import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { NODE_ENV } from "@/lib/node-env"
import { env as clientEnv } from "@/web-next-client"

export const env = createEnv({
  client: {
    NEXT_PUBLIC_API_URL: z.url(),
    NEXT_PUBLIC_APP_URL: z.url(),
    NEXT_PUBLIC_NODE_ENV: NODE_ENV,
    NEXT_PUBLIC_POSTHOG_HOST: z.url().optional(),
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_PROXY: z.enum(["false", "true"]).optional(),
    NEXT_PUBLIC_POSTHOG_UI_HOST: z.url().optional(),
    NEXT_PUBLIC_USERJOT_URL: z.url().optional(),
  },
  clientPrefix: "NEXT_PUBLIC_",
  emptyStringAsUndefined: true,
  runtimeEnv: {
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
    NODE_ENV: process.env.NODE_ENV,
    ...clientEnv,
  },
  server: {
    INTERNAL_API_URL: z.url().optional(),
    NODE_ENV,
  },
})
