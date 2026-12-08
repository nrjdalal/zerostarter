import { definePackageConfig } from "@packages/config/tsdown"
import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/api-hono"

export default definePackageConfig({
  deps: { alwaysBundle: [/^@packages\//], neverBundle: ["bun"] },
  env,
  getSafeEnv,
  name: "@api/hono",
})
