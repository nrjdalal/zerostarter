import { ACCESS_ROLE } from "@packages/auth/access"
import { assertConsoleAccess } from "@packages/auth/next"
import type { Metadata } from "next"

import { ActivityDataTable } from "@/app/(console)/console/activity/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  title: "Activity",
  alternates: { canonical: "/console/activity" },
}

// Admin and above, like Access: this names who changed whose account, which is not a member's business. The console layout only guarantees member, so the page asserts its own rung.
const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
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

export default Page
