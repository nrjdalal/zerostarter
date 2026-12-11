import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess } from "@/lib/auth/console"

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
