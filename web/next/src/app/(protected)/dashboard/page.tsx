import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  title: "Dashboard",
  alternates: { canonical: "/dashboard" },
}

const Page = async () => {
  await assertDashboardAccess()

  return (
    <PageShell>
      <PageHeader
        title="Dashboard"
        description="Intentionally empty. Auth, orgs, and the API are wired; this page is where your product begins."
      />
    </PageShell>
  )
}

export default Page
