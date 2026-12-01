import "@packages/env/load-dotenv"
import { getSafeEnv } from "@packages/env"
import { env } from "@packages/env/web-start"
import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite"

getSafeEnv(env, "@web/start")

export default defineConfig({
  envDir: "../..",
  plugins: [tanstackStart(), react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    port: Number(process.env.PORT) || 3001,
    strictPort: true,
  },
})
