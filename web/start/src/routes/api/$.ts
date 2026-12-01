import { createFileRoute } from "@tanstack/react-router"

import { config } from "@/lib/config"

const proxy = async ({ request }: { request: Request }) => {
  const { pathname, search } = new URL(request.url)
  const headers = new Headers(request.headers)
  headers.delete("host")
  const init: RequestInit & { duplex: "half" } = {
    body: request.body,
    duplex: "half",
    headers,
    method: request.method,
    redirect: "manual",
  }
  const upstream = await fetch(
    new URL(pathname + search, config.api.internalUrl() ?? config.api.url),
    init,
  )
  const answer = new Headers(upstream.headers)
  answer.delete("content-encoding")
  answer.delete("content-length")
  return new Response(upstream.body, {
    headers: answer,
    status: upstream.status,
    statusText: upstream.statusText,
  })
}

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      DELETE: proxy,
      GET: proxy,
      HEAD: proxy,
      OPTIONS: proxy,
      PATCH: proxy,
      POST: proxy,
      PUT: proxy,
    },
  },
})
