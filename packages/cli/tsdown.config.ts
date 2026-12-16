import { resolve } from "pathe"
import { defineConfig } from "tsdown"

export default defineConfig({
  alias: {
    "@packages/config/site": resolve(import.meta.dirname, "../config/src/site.ts"),
  },
  entry: {
    "bin/index": "bin/index.ts",
    index: "src/index.ts",
  },
  minify: true,
})
