type PostHogEnv = {
  NEXT_PUBLIC_POSTHOG_HOST?: string
  NEXT_PUBLIC_POSTHOG_PROXY?: string
  NEXT_PUBLIC_POSTHOG_UI_HOST?: string
}

const cloudHost = /^https:\/\/([a-z]+)\.i\.posthog\.com$/

export const posthogHosts = (env: PostHogEnv) => {
  const host = (env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com").replace(/\/+$/, "")
  const proxy = env.NEXT_PUBLIC_POSTHOG_PROXY === "true"
  const region = host.match(cloudHost)?.[1]
  const assetsHost = region ? `https://${region}-assets.i.posthog.com` : host
  const proxyUiHost = region ? `https://${region}.posthog.com` : host
  return {
    apiHost: proxy ? "/ingest" : host,
    proxy,
    rewrites: proxy
      ? [
          { destination: `${assetsHost}/static/:path*`, source: "/ingest/static/:path*" },
          { destination: `${assetsHost}/array/:path*`, source: "/ingest/array/:path*" },
          { destination: `${host}/:path*`, source: "/ingest/:path*" },
        ]
      : [],
    uiHost: env.NEXT_PUBLIC_POSTHOG_UI_HOST || (proxy ? proxyUiHost : undefined),
  }
}
