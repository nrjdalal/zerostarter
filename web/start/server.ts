const { default: handler } = await import(`${import.meta.dir}/dist/server/server.js`)

const gzip = (request: Request, response: Response) => {
  if (!/^text\/|json|xml/.test(response.headers.get("Content-Type") ?? "")) return response
  const accepted = request.headers.get("Accept-Encoding")?.includes("gzip") && response.body
  const body = accepted ? accepted.pipeThrough(new CompressionStream("gzip")) : response.body
  const zipped = new Response(body, response)
  zipped.headers.append("Vary", "Accept-Encoding")
  if (accepted) zipped.headers.set("Content-Encoding", "gzip")
  if (accepted) zipped.headers.delete("Content-Length")
  return zipped
}

const routes: Record<string, Response | ((request: Request) => Response)> = {}
for await (const path of new Bun.Glob("**/*").scan("dist/client")) {
  const hashed = path.startsWith("assets/")
  const route = `/${path}`.replace(/\/index\.html$/, "") || "/"
  const page = route !== `/${path}`
  const icon = path === "favicon.ico" || path === "icon.svg"
  const headers: Record<string, string> = page
    ? { "Cache-Control": "s-maxage=31536000", "Content-Type": "text/html; charset=utf-8" }
    : hashed
      ? { "Cache-Control": "public, max-age=31536000, immutable" }
      : { "Cache-Control": `public, max-age=0${icon ? ", must-revalidate" : ""}` }
  const file = () => new Response(Bun.file(`dist/client/${path}`), { headers })
  routes[route] = hashed || page ? (request) => gzip(request, file()) : file()
}

Bun.serve({
  fetch: async (request) => gzip(request, await handler.fetch(request)),
  port: process.env.PORT ?? 3000,
  routes,
})
