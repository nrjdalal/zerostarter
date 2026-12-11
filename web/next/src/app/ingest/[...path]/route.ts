import { env } from "@packages/env/web-next"

import { posthogHosts } from "@/lib/posthog"

const { forward } = posthogHosts(env)

const ingest = async (request: Request) => {
  if (!forward) return new Response(null, { status: 404 })
  return forward(request)
}

export const GET = ingest
export const POST = ingest
