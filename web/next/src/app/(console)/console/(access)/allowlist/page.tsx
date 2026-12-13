import { ACCESS_ROLE } from "@packages/auth/access"
import { assertConsoleAccess } from "@packages/auth/next"
import { features } from "@packages/config/site"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { AllowlistDataTable } from "@/app/(console)/console/(access)/allowlist/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  title: "Allowlist",
  alternates: { canonical: "/console/allowlist" },
}

// Access surfaces are an admin concern, and the console layout only guarantees member, so this page asserts its own rung. h-svh makes the shell definite so the table fills the viewport and scrolls internally.
const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  if (!features.allowlist) notFound()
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

export default Page
