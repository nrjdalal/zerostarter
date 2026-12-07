import type { NodeEnv } from "@/lib/node-env"

// Version info - injected at build time via tsdown define
declare const __VERSION__: string
declare const __GIT_SHA__: string
declare const __BUILD_VERSION__: string

export const VERSION = __VERSION__
export const GIT_SHA = __GIT_SHA__
export const BUILD_VERSION = __BUILD_VERSION__

// Baked __GIT_SHA__ freezes at the last source-changing build under turbo cache replays; prefer the platform's deploy-time sha when one exists (#428)
export function getBuildVersion(): string {
  const sha =
    typeof process === "undefined"
      ? ""
      : (process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.GIT_SHA ?? "")
  return sha ? `${VERSION}-${sha}` : BUILD_VERSION
}

function createEnvChecker(env: NodeEnv) {
  return (nodeEnv: string | undefined): boolean => {
    return nodeEnv === env
  }
}

export const isLocal = createEnvChecker("local")
export const isDevelopment = createEnvChecker("development")
export const isTest = createEnvChecker("test")
export const isStaging = createEnvChecker("staging")
export const isProduction = createEnvChecker("production")
