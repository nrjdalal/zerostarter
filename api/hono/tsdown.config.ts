import { definePackageConfig } from "@packages/config/tsdown"
import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/api-hono"

export default definePackageConfig({
  name: "@api/hono",
  deps: { alwaysBundle: [/^@packages\//], neverBundle: ["bun"] },
  env,
  getSafeEnv,
})
