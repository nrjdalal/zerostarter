import type { NodeEnv } from "@/lib/node-env"
import { polyfillClient } from "@/lib/polyfill"

export { BUILD_VERSION, getBuildVersion, isDevelopment, isProduction } from "@/lib/constants"

const optional = (value: string | undefined) => value || undefined

export const env = {
  NEXT_PUBLIC_API_URL: polyfillClient(
    process.env.NEXT_PUBLIC_API_URL,
    "https://polyfill.url",
  ) as string,
  NEXT_PUBLIC_APP_URL: polyfillClient(
    process.env.NEXT_PUBLIC_APP_URL,
    "https://polyfill.url",
  ) as string,
  NEXT_PUBLIC_NODE_ENV: process.env.NODE_ENV as NodeEnv,
  NEXT_PUBLIC_POSTHOG_HOST: optional(process.env.NEXT_PUBLIC_POSTHOG_HOST),
  NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: optional(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN),
  NEXT_PUBLIC_POSTHOG_PROXY: optional(process.env.NEXT_PUBLIC_POSTHOG_PROXY),
  NEXT_PUBLIC_POSTHOG_UI_HOST: optional(process.env.NEXT_PUBLIC_POSTHOG_UI_HOST),
  NEXT_PUBLIC_USERJOT_URL: optional(process.env.NEXT_PUBLIC_USERJOT_URL),
}
