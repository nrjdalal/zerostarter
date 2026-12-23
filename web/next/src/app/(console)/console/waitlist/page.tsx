import { ACCESS_ROLE } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { notFound } from "next/navigation"

import { WaitlistDataTable } from "@/app/(console)/console/waitlist/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess, consoleMetadata } from "@/lib/auth/console"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const generateMetadata = consoleMetadata(
  {
    title: "Signups",
    alternates: { canonical: "/console/waitlist" },
  },
  ACCESS_ROLE,
)

// h-svh makes the shell definite so the table fills the viewport and scrolls internally. The rung and why it is its own nav group are argued at its entry in the route table, `lib/routes.ts`.
const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  if (!features.waitlist) notFound()
  return (
    <PageShell className="flex h-svh flex-col">
      <PageHeader
        title="Signups"
        description="Who has asked to be told when this launches, newest first. Copy a selection to reach them, or remove a signup that should not be there."
      />
      <WaitlistDataTable />
    </PageShell>
  )
}

export default Page
