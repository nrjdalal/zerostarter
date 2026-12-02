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
  const cache = hashed ? "public, max-age=31536000, immutable" : "public, max-age=0"
  const file = () =>
    new Response(Bun.file(`dist/client/${path}`), { headers: { "Cache-Control": cache } })
  routes[`/${path}`] = hashed ? (request) => gzip(request, file()) : file()
}

Bun.serve({
  fetch: async (request) => gzip(request, await handler.fetch(request)),
  port: process.env.PORT ?? 3000,
  routes,
})
