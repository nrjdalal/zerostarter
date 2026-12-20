import { z } from "zod"

import "@/load-dotenv"
import { defineEnv } from "@/lib/define-env"
import { polyfillServer } from "@/lib/polyfill"
import { dockerHostUrl } from "@/lib/postgres-url"

export const env = defineEnv({
  runtime: {
    POSTGRES_URL: polyfillServer(
      process.env.INTERNAL_API_URL
        ? dockerHostUrl(process.env.POSTGRES_URL)
        : process.env.POSTGRES_URL,
      "postgres://polyfill.local:5432/db",
    ),
  },
  server: {
    POSTGRES_URL: z.url(),
  },
})
