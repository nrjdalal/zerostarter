import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({
  name: "@packages/config",
  entry: ["src/console.ts", "src/features.ts", "src/limits.ts", "src/site.ts"],
})
