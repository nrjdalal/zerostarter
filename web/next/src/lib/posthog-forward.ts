// WHY: only what PostHog reads goes on, so the browser's cookies and the headers the host adds to a Function's request (Vercel's OIDC token among them) stay here
const forwardedHeaders = [
  "accept",
  "content-encoding",
  "content-length",
  "content-type",
  "user-agent",
  "x-forwarded-for",
]

export const forwardToPostHog = async (
  request: Request,
  upstream: (pathname: string) => string,
) => {
  const url = new URL(request.url)
  const headers = new Headers()
  for (const name of forwardedHeaders) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  const response = await fetch(`${upstream(url.pathname)}${url.search}`, {
    body: request.body,
    duplex: "half",
    headers,
    method: request.method,
    redirect: "manual",
  } as RequestInit)
  const responseHeaders = new Headers(response.headers)
  for (const name of ["content-encoding", "content-length", "set-cookie"])
    responseHeaders.delete(name)
  return new Response(response.body, { headers: responseHeaders, status: response.status })
}
