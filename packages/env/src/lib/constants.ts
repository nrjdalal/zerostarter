import type { NodeEnv } from "@/lib/node-env"

// Version info - injected at build time via tsdown define
declare const __VERSION__: string
declare const __BUILD_VERSION__: string

export const BUILD_VERSION = __BUILD_VERSION__

// The baked sha freezes at the last source-changing build under turbo cache replays; prefer the platform's deploy-time sha when one exists
export const getBuildVersion = (): string => {
  const sha =
    typeof process === "undefined"
      ? ""
      : (process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.GIT_SHA ?? "")
  return sha ? `${__VERSION__}-${sha}` : BUILD_VERSION
}

const createEnvChecker = (env: NodeEnv) => (nodeEnv: string | undefined) => nodeEnv === env

export const isLocal = createEnvChecker("local")
export const isDevelopment = createEnvChecker("development")
export const isTest = createEnvChecker("test")
export const isStaging = createEnvChecker("staging")
export const isProduction = createEnvChecker("production")
