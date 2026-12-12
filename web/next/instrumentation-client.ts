import { env } from "@packages/env/web-next-client"

import { posthogHosts } from "@/lib/posthog"

const token = env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
const { apiHost, rewriteRequestPath, uiHost } = posthogHosts(env)

if (token) {
  const start = () =>
    import("posthog-js").then(({ default: posthog }) =>
      posthog.init(token, {
        api_host: apiHost,
        defaults: "2026-05-30",
        ...(rewriteRequestPath && { rewriteRequestPath }),
        ...(uiHost && { ui_host: uiHost }),
      }),
    )
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(start, { timeout: 1000 })
      : setTimeout(start)
  if (document.readyState === "complete") idle()
  else window.addEventListener("load", idle, { once: true })
}
