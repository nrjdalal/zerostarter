type PostHogEnv = {
  NEXT_PUBLIC_POSTHOG_HOST?: string
  NEXT_PUBLIC_POSTHOG_PROXY?: string
  NEXT_PUBLIC_POSTHOG_UI_HOST?: string
}

const cloudHost = /^https:\/\/([a-z]+)\.i\.posthog\.com$/

// WHY: EasyPrivacy blocks "/i/v0/e/" on every host, so through the proxy events travel on a path of their own
const eventPath = "/i/v0/e/"
const proxyEventPath = "/ingest/i-v0-e"

const rewriteRequestPath = (url: URL) => {
  if (url.pathname === `/ingest${eventPath}`) url.pathname = proxyEventPath
  return url
}

export const posthogHosts = (env: PostHogEnv) => {
  const host = (env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com").replace(/\/+$/, "")
  const proxy = env.NEXT_PUBLIC_POSTHOG_PROXY === "true"
  const region = host.match(cloudHost)?.[1]
  const assetsHost = region ? `https://${region}-assets.i.posthog.com` : host
  const proxyUiHost = region ? `https://${region}.posthog.com` : host
  return {
    apiHost: proxy ? "/ingest" : host,
    proxy,
    rewriteRequestPath: proxy ? rewriteRequestPath : undefined,
    rewrites: proxy
      ? [
          { destination: `${host}${eventPath}`, source: proxyEventPath },
          { destination: `${assetsHost}/static/:path*`, source: "/ingest/static/:path*" },
          { destination: `${assetsHost}/array/:path*`, source: "/ingest/array/:path*" },
          { destination: `${host}/:path*`, source: "/ingest/:path*" },
        ]
      : [],
    uiHost: env.NEXT_PUBLIC_POSTHOG_UI_HOST || (proxy ? proxyUiHost : undefined),
  }
}
