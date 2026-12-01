import { createFileRoute } from "@tanstack/react-router"
import { createFromSource } from "fumadocs-core/search/server"

import { getConsoleSession } from "@/lib/auth/console"
import { contentSource } from "@/lib/content"

// Gated console docs search: 404 for anyone without console access so the index never leaks; never statically cached.
const consoleDocs = contentSource("console")

const search = createFromSource(consoleDocs.source, {
  // https://docs.orama.com/docs/orama-js/supported-languages
  language: "english",
})

async function GET({ request }: { request: Request }) {
  if (!consoleDocs.enabled || !(await getConsoleSession())) {
    return new Response(null, { status: 404 })
  }
  return search.GET(request)
}

export const Route = createFileRoute("/api/console/search")({ server: { handlers: { GET } } })
