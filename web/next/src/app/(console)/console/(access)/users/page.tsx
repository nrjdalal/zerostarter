import { ACCESS_ROLE } from "@packages/auth/access"

import { UsersDataTable } from "@/app/(console)/console/(access)/users/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess, consoleMetadata } from "@/lib/auth/console"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const generateMetadata = consoleMetadata(
  {
    title: "Users",
    alternates: { canonical: "/console/users" },
  },
  ACCESS_ROLE,
)

// Access surfaces are an admin concern, and the console layout only guarantees member, so this page asserts its own rung. It lists every account's email, which is not a member's business. h-svh makes the shell definite so the table's flex chain can fill the viewport and scroll internally.
const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  return (
    <PageShell className="flex h-svh flex-col">
      <PageHeader
        title="Users"
        description="Everyone with an account, most recently active first. Search by name or email, filter by role, or sort by any column."
      />
      <UsersDataTable />
    </PageShell>
  )
}

export default Page
