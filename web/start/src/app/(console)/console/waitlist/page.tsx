import { ACCESS_ROLE, reachesConsole } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { createFileRoute, notFound } from "@tanstack/react-router"

import NotFound from "@/app/(console)/console/not-found"
import { WaitlistDataTable } from "@/app/(console)/console/waitlist/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// h-svh makes the shell definite so the table fills the viewport and scrolls internally. The rung and why it is its own nav group are argued where the group is declared, in the console sidebar.
export const Route = createFileRoute("/(console)/console/waitlist/")({
  beforeLoad: ({ context }) => {
    if (!reachesConsole(context.user, ACCESS_ROLE) || !features.waitlist) throw notFound()
  },
  component: Page,
  notFoundComponent: NotFound,
})

function Page() {
  return (
    <PageShell size="lg" className="flex h-svh flex-col">
      <PageHeader
        title="Signups"
        description="Who has asked to be told when this launches, newest first. Copy a selection to reach them, or remove a signup that should not be there."
      />
      <WaitlistDataTable />
    </PageShell>
  )
}
