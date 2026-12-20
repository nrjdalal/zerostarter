import type { Metadata } from "next"

import { UserAvatarForm } from "@/app/(protected)/dashboard/settings/user/components/user-avatar-form"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

// WHY: allowed to block, since the page awaits the session gate, as the dashboard page does
export const instant = false

export const metadata: Metadata = {
  title: "User settings",
  alternates: { canonical: "/dashboard/settings/user" },
}

const Page = async () => {
  const { user } = await assertDashboardAccess()

  return (
    <PageShell>
      <PageHeader
        title="User settings"
        description="Your profile picture, as others see it across the app."
      />
      <UserAvatarForm user={user} />
    </PageShell>
  )
}

export default Page
