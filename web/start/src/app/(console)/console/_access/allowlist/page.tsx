import { features } from "@packages/config/site"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { AllowlistDataTable } from "@/app/(console)/console/_access/allowlist/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// Access surfaces are an admin concern, and the console layout only guarantees member, so the group's layout asserts one. h-svh makes the shell definite so the table fills the viewport and scrolls internally.
export const Route = createFileRoute("/(console)/console/_access/allowlist/")({
  beforeLoad: () => {
    if (!features.allowlist) throw notFound()
  },
  component: Page,
})

function Page() {
  return (
    <PageShell size="lg" className="flex h-svh flex-col">
      <PageHeader
        title="Allowlist"
        description="Who gets into the console. Anyone can sign up and use the dashboard; a rule here lifts matching people to member on their next sign-in."
      />
      <AllowlistDataTable />
    </PageShell>
  )
}
