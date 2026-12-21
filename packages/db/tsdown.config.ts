import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/db"
import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({
  name: "@packages/db",
  deps: { neverBundle: ["bun"] },
  env,
  getSafeEnv,
})
