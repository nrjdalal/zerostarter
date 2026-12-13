import { assertConsoleAccess } from "@packages/auth/next"
import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  alternates: { canonical: "/console" },
}

const Page = async () => {
  await assertConsoleAccess()
  return (
    <PageShell>
      <PageHeader
        title="Console"
        description="Intentionally minimal. Admin surfaces live in the sidebar for admins and owners; a member sees the docs."
      />
    </PageShell>
  )
}

export default Page
