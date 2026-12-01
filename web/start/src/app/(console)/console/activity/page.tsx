import { ACCESS_ROLE, reachesConsole } from "@packages/auth/access"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { ActivityDataTable } from "@/app/(console)/console/activity/components/data-table"
import NotFound from "@/app/(console)/console/not-found"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// Admin and above, like Access: this names who changed whose account, which is not a member's business. The console layout only guarantees member, so the page asserts its own rung.
export const Route = createFileRoute("/(console)/console/activity/")({
  beforeLoad: ({ context }) => {
    if (!reachesConsole(context.user, ACCESS_ROLE)) throw notFound()
  },
  component: Page,
  notFoundComponent: NotFound,
})

function Page() {
  return (
    <PageShell size="lg" className="flex h-svh flex-col">
      <PageHeader
        title="Activity"
        description="Every change the console has made, newest first. Nothing here is ever edited or removed."
      />
      <ActivityDataTable />
    </PageShell>
  )
}
