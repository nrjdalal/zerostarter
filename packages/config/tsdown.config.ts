import { defineConfig } from "tsdown"

export default defineConfig({
  entry: ["src/console.ts", "src/files.ts", "src/limits.ts", "src/site.ts"],
  minify: true,
  outDir: "dist",
})
