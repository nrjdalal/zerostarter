import { createFileRoute } from "@tanstack/react-router"

import { config } from "@/lib/config"

const proxy = ({ request }: { request: Request }) => {
  const { pathname, search } = new URL(request.url)
  const url = `${config.api.internalUrl || config.api.url}${pathname}${search}`
  return fetch(new Request(url, request), { redirect: "manual" })
}

export const Route = createFileRoute("/api/$")({
  server: { handlers: { ANY: proxy } },
})
