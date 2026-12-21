import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({
  name: "zerostarter",
  entry: {
    "bin/index": "bin/index.ts",
    index: "src/index.ts",
  },
})
