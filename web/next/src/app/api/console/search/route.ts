import { getConsoleSession } from "@packages/auth/next"
import { createFromSource } from "fumadocs-core/search/server"

import { contentSource } from "@/lib/content"

const consoleDocs = contentSource("console")

const search = createFromSource(consoleDocs.source, {
  // https://docs.orama.com/docs/orama-js/supported-languages
  language: "english",
})

// Gated console docs search: 404 for anyone without console access so the index never leaks; it reads the session, so it is never statically cached.
export const GET = async (request: Request) => {
  if (!consoleDocs.enabled || !(await getConsoleSession())) {
    return new Response(null, { status: 404 })
  }
  return search.GET(request)
}
