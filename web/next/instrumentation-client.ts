import { env } from "@packages/env/web-next-client"

const token = env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN

if (token) {
  // oxlint-disable-next-line func-style -- reads token, narrowed above, which a hoisted function declaration loses
  const start = () => {
    return import("posthog-js").then(({ default: posthog }) =>
      posthog.init(token, {
        api_host: env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com",
        defaults: "2026-05-30",
      }),
    )
  }
  function idle() {
    return "requestIdleCallback" in window
      ? requestIdleCallback(start, { timeout: 1000 })
      : setTimeout(start)
  }
  if (document.readyState === "complete") idle()
  else window.addEventListener("load", idle, { once: true })
}
