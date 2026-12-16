import { definePackageConfig } from "@packages/config/tsdown"
import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/db"

export default definePackageConfig({
  name: "@packages/db",
  deps: { neverBundle: ["bun"] },
  entry: ["src/index.ts", "src/worker.ts"],
  env,
  getSafeEnv,
})
