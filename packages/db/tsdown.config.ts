import { definePackageConfig } from "@packages/config/tsdown"
import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/db"

export default definePackageConfig({
  deps: { neverBundle: ["bun"] },
  env,
  getSafeEnv,
  name: "@packages/db",
})
