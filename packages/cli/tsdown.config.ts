import { defineConfig } from "tsdown"

export default defineConfig({
  entry: {
    "bin/index": "bin/index.ts",
    index: "src/index.ts",
  },
  minify: true,
})
