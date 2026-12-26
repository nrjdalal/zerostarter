import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/files"
import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({ name: "@packages/files", env, getSafeEnv })
