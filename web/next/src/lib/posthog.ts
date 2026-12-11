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
  // WHY: a rewrite to PostHog would carry the browser's cookies for this origin, the session cookie among them, so /ingest forwards each request without them
  const forward = async (request: Request) => {
    const url = new URL(request.url)
    const headers = new Headers(request.headers)
    for (const name of ["authorization", "connection", "cookie", "host"]) headers.delete(name)
    const response = await fetch(`${upstream(url.pathname)}${url.search}`, {
      body: request.body,
      duplex: "half",
      headers,
      method: request.method,
      redirect: "manual",
    } as RequestInit)
    const responseHeaders = new Headers(response.headers)
    responseHeaders.delete("content-encoding")
    responseHeaders.delete("content-length")
    return new Response(response.body, { headers: responseHeaders, status: response.status })
  }
  return {
    apiHost: proxy ? "/ingest" : host,
    forward: proxy ? forward : undefined,
    proxy,
    rewriteRequestPath: proxy ? rewriteRequestPath : undefined,
    uiHost: proxy ? (region ? `https://${region}.posthog.com` : host) : undefined,
  }
}
