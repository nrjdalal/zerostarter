import { env } from "@packages/env/web-next"

import { posthogHosts } from "@/lib/posthog"
import { forwardToPostHog } from "@/lib/posthog-forward"

const { upstream } = posthogHosts(env)

const ingest = async (request: Request) => {
  if (!upstream) return new Response(null, { status: 404 })
  return forwardToPostHog(request, upstream)
}

export const GET = ingest
export const POST = ingest
