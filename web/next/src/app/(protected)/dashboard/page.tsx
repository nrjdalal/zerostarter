import { redirect } from "next/navigation"

import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { auth } from "@/lib/auth"

const Page = async () => {
  if (!(await auth.api.getSession({ disableCookieCache: true }))?.user) redirect("/")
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
