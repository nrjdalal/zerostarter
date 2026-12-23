import { ACCESS_ROLE } from "@packages/auth/access"

import { ActivityDataTable } from "@/app/(console)/console/activity/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess, consoleMetadata } from "@/lib/auth/console"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const generateMetadata = consoleMetadata(
  {
    title: "Activity",
    alternates: { canonical: "/console/activity" },
  },
  ACCESS_ROLE,
)

// Admin and above, like Access: this names who changed whose account, which is not a member's business. The console layout only guarantees member, so the page asserts its own rung.
const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  return (
    <PageShell className="flex h-svh flex-col">
      <PageHeader
        title="Activity"
        description="Every change the console has made, newest first. Nothing here is ever edited or removed."
      />
      <ActivityDataTable />
    </PageShell>
  )
}

export default Page
