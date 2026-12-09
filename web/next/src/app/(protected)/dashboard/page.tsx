import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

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
