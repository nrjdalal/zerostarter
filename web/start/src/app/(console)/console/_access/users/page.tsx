import { createFileRoute } from "@tanstack/react-router"

import { UsersDataTable } from "@/app/(console)/console/_access/users/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// Access surfaces are an admin concern, and the console layout only guarantees member, so the group's layout asserts one. It lists every account's email, which is not a member's business. h-svh makes the shell definite so the table's flex chain can fill the viewport and scroll internally.
export const Route = createFileRoute("/(console)/console/_access/users/")({ component: Page })

function Page() {
  return (
    <PageShell size="lg" className="flex h-svh flex-col">
      <PageHeader
        title="Users"
        description="Everyone with an account, newest first. Search by name or email, filter by role, or sort by any column."
      />
      <UsersDataTable />
    </PageShell>
  )
}
