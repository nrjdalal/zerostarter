import { defineConfig } from "tsdown"

export default defineConfig({
  entry: ["src/client.ts", "src/index.ts"],
  minify: true,
})
