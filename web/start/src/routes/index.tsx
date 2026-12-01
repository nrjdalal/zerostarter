import { site } from "@packages/config/site"
import { createFileRoute } from "@tanstack/react-router"

import { apiClient, unwrap } from "@/lib/api/client"

export const Route = createFileRoute("/")({
  component: Home,
  loader: async () => {
    const { data, error } = await unwrap(apiClient().health.$get())
    if (error) throw new Error(error.message)
    return data
  },
})

function Home() {
  const health = Route.useLoaderData()

  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col justify-center gap-2 p-6">
      <h1 className="text-2xl font-semibold">{site.name}</h1>
      <p>{site.tagline}</p>
      <p className="font-mono text-sm">{`API ${health.message}, v${health.version}, ${health.environment}`}</p>
    </main>
  )
}
