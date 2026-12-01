import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { NODE_ENV } from "@/lib/node-env"
import { polyfillClient } from "@/lib/polyfill"

export const env = createEnv({
  server: {
    INTERNAL_API_URL: z.url().optional(),
    NODE_ENV,
  },
  clientPrefix: "VITE_",
  client: {
    VITE_API_URL: z.url(),
    VITE_APP_URL: z.url(),
  },
  runtimeEnv: {
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
    NODE_ENV: process.env.NODE_ENV,
    VITE_API_URL: polyfillClient(process.env.VITE_API_URL, "https://polyfill.url"),
    VITE_APP_URL: polyfillClient(process.env.VITE_APP_URL, "https://polyfill.url"),
  },
  emptyStringAsUndefined: true,
})
