import { BUILD_VERSION, env } from "@packages/env/web-start-client"
import { createIsomorphicFn } from "@tanstack/react-start"

export const config = {
  app: {
    url: env.VITE_APP_URL,
    version: BUILD_VERSION,
  },

  api: {
    url: env.VITE_API_URL,
    internalUrl: createIsomorphicFn().server(() => process.env.INTERNAL_API_URL || undefined),
  },
} as const
