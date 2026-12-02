import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { getSafeEnv } from "@packages/env"
import "@packages/env/load-dotenv"
import { env } from "@packages/env/web-next"
import babel from "@rolldown/plugin-babel"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react"
import rsc from "@vitejs/plugin-rsc"
import { fumadocsMdx } from "fumadocs-mdx/vite"
import { defineConfig } from "vite"
import { imagetools } from "vite-imagetools"

getSafeEnv(env, "@web/next")

const isPrivate = (() => {
  for (const candidate of [".generated/web-env.json", "../../.generated/web-env.json"]) {
    try {
      return JSON.parse(readFileSync(resolve(process.cwd(), candidate), "utf8")).isPrivate === true
    } catch {
      continue
    }
  }
  return false
})()

export default defineConfig({
  define: Object.fromEntries(
    Object.entries({
      ...env,
      NEXT_PUBLIC_IS_PRIVATE: String(isPrivate),
      VERCEL: process.env.VERCEL,
    })
      .filter(([key]) => /^(NEXT_PUBLIC_|VERCEL$)/.test(key))
      .map(([key, value]) => [`process.env.${key}`, JSON.stringify(value ?? "")]),
  ),
  environments: { rsc: { resolve: { noExternal: true } } },
  plugins: [
    fumadocsMdx(),
    imagetools({ exclude: [] }),
    tanstackStart({
      prerender: {
        enabled: true,
        failOnError: false,
        filter: ({ path }) => /^\/((docs(\/[^#.?]*)?|hire|resume|waitlist)\/?)?$/.test(path),
      },
      rsc: { enabled: true },
      router: {
        indexToken: "page",
        routeFileIgnorePattern: "^(components|(error|not-found|providers)\\.tsx?)$",
        routesDirectory: "app",
        routeToken: /layout|route/,
      },
    }),
    rsc(),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  resolve: { tsconfigPaths: true },
  server: { port: Number(process.env.PORT), strictPort: true },
  ssr: { external: ["@takumi-rs/core", "takumi-js"] },
})
