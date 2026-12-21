import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/api-hono"
import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({
  name: "@api/hono",
  deps: { alwaysBundle: [/^@packages\//], neverBundle: ["bun"] },
  env,
  getSafeEnv,
})
