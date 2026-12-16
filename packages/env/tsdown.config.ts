import { execSync } from "node:child_process"

import { defineConfig } from "tsdown"

import pkg from "../../package.json" with { type: "json" }

// WHY: a deploy's sha wins over git's, as getBuildVersion() reads it; turbo.json hashes both, so a new deploy sha misses the cache.
const getGitSha = () => {
  const deploy = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.GIT_SHA
  if (deploy) return deploy
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf-8" }).trim()
  } catch {
    return ""
  }
}

const VERSION = pkg.version as string
const GIT_SHA = getGitSha()
const BUILD_VERSION = GIT_SHA ? `${VERSION}-${GIT_SHA}` : VERSION

export default defineConfig({
  define: {
    __BUILD_VERSION__: JSON.stringify(BUILD_VERSION),
    __GIT_SHA__: JSON.stringify(GIT_SHA),
    __VERSION__: JSON.stringify(VERSION),
  },
  dts: {},
  entry: [
    "src/api-hono.ts",
    "src/auth.ts",
    "src/db.ts",
    "src/index.ts",
    "src/load-dotenv.ts",
    "src/rate-limit.ts",
    "src/web-next-client.ts",
    "src/web-next.ts",
  ],
  minify: true,
  outDir: "dist",
})
