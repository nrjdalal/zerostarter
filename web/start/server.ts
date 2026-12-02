const { default: handler } = await import(`${import.meta.dir}/dist/server/server.js`)

const routes: Record<string, Response> = {}
for await (const file of new Bun.Glob("**/*").scan("dist/client")) {
  const cache = file.startsWith("assets/")
    ? "public, max-age=31536000, immutable"
    : "public, max-age=0"
  routes[`/${file}`] = new Response(Bun.file(`dist/client/${file}`), {
    headers: { "Cache-Control": cache },
  })
}

Bun.serve({ fetch: handler.fetch, port: process.env.PORT ?? 3000, routes })
