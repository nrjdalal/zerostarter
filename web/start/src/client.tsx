import { env } from "@packages/env/web-next-client"
import { StartClient } from "@tanstack/react-start/client"
import { startTransition, StrictMode } from "react"
import { hydrateRoot } from "react-dom/client"

const token = env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN

if (token) {
  const start = () =>
    import("posthog-js").then(({ default: posthog }) =>
      posthog.init(token, {
        api_host: env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com",
        defaults: "2026-05-30",
      }),
    )
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(start, { timeout: 1000 })
      : setTimeout(start)
  if (document.readyState === "complete") idle()
  else window.addEventListener("load", idle, { once: true })
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  )
})
