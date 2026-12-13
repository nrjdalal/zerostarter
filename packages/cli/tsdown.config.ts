import { fileURLToPath } from "node:url"

import { defineConfig } from "tsdown"

export default defineConfig({
  alias: {
    "@packages/config/site": fileURLToPath(new URL("../config/src/site.ts", import.meta.url)),
  },
  entry: {
    "bin/index": "bin/index.ts",
    index: "src/index.ts",
  },
  minify: true,
})
