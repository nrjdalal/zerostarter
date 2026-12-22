import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({
  entry: {
    "bin/index": "bin/index.ts",
    index: "src/index.ts",
  },
})
