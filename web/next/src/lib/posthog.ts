type PostHogEnv = {
  NEXT_PUBLIC_POSTHOG_HOST?: string
  NEXT_PUBLIC_POSTHOG_PROXY?: string
}

const cloudHost = /^https:\/\/([a-z]+)\.i\.posthog\.com$/

// WHY: EasyPrivacy blocks "/i/v0/e/" and PostHog's add-on script names on every host, so through the proxy both travel on paths of their own
const eventPath = "/i/v0/e/"
const proxyEventPath = "/ingest/i-v0-e"
const proxyScript = /^\/ingest\/static\/(.+)\.js$/

const rewriteRequestPath = (url: URL) => {
  if (url.pathname === `/ingest${eventPath}`) url.pathname = proxyEventPath
  else url.pathname = url.pathname.replace(proxyScript, "/ingest/assets/$1")
  return url
}

export const posthogHosts = (env: PostHogEnv) => {
  const host = (env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com").replace(/\/+$/, "")
  const proxy = env.NEXT_PUBLIC_POSTHOG_PROXY === "true"
  const region = host.match(cloudHost)?.[1]
  const assetsHost = region ? `https://${region}-assets.i.posthog.com` : host
  const upstream = (pathname: string) => {
    const path = pathname.slice("/ingest".length)
    if (pathname === proxyEventPath) return `${host}${eventPath}`
    if (path.startsWith("/assets/"))
      return `${assetsHost}/static/${path.slice("/assets/".length)}.js`
    if (path.startsWith("/static/") || path.startsWith("/array/")) return `${assetsHost}${path}`
    return `${host}${path}`
  }
  return {
    apiHost: proxy ? "/ingest" : host,
    proxy,
    rewriteRequestPath: proxy ? rewriteRequestPath : undefined,
    uiHost: proxy ? (region ? `https://${region}.posthog.com` : host) : undefined,
    upstream: proxy ? upstream : undefined,
  }
}
