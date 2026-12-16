import { definePackageConfig } from "@packages/config/tsdown"
import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/rate-limit"

export default definePackageConfig({
  name: "@packages/rate-limit",
  env,
  getSafeEnv,
})
