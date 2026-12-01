import { ACCESS_ROLE, reachesConsole } from "@packages/auth/access"
import { createFileRoute, notFound } from "@tanstack/react-router"

export const Route = createFileRoute("/(console)/console/_access")({
  beforeLoad: ({ context }) => {
    if (!reachesConsole(context.user, ACCESS_ROLE)) throw notFound()
  },
})
