import { env } from "@packages/env/db"
import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dbCredentials: {
    url: env.POSTGRES_URL,
  },
  dialect: "postgresql",
  out: "drizzle",
  schema: "src/schema",
})
