import { createFileRoute, type ErrorRouteComponent } from "@tanstack/react-router"

import ProtectedError from "@/app/_protected/error"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

export const Route = createFileRoute("/_protected/dashboard/")({
  component: Page,
  errorComponent: ProtectedError as ErrorRouteComponent,
})

function Page() {
  return (
    <PageShell>
      <PageHeader
        title="Dashboard"
        description="Intentionally empty. Auth, orgs, and the API are wired; this page is where your product begins."
      />
    </PageShell>
  )
}
