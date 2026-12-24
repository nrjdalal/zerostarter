import { DELETE_ACCOUNT_SIGN_IN_AGE } from "@packages/config/limits"
import type { Metadata } from "next"

import { DeleteAccount } from "@/app/(protected)/dashboard/user/settings/components/delete-account"
import { Devices } from "@/app/(protected)/dashboard/user/settings/components/devices"
import { NameForm } from "@/app/(protected)/dashboard/user/settings/components/name-form"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { Field, FieldTitle } from "@/components/ui/field"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

// WHY: allowed to block, since the page awaits the session gate, as the dashboard page does (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  title: "Settings",
  alternates: { canonical: "/dashboard/user/settings" },
}

const Page = async () => {
  const { session, user } = await assertDashboardAccess()

  return (
    <PageShell>
      <PageHeader title="Settings" description="Manage your account settings." />
      <div className="flex max-w-2xl flex-col gap-8">
        <NameForm name={user.name} />
        <Field>
          <FieldTitle>Email</FieldTitle>
          <p className="text-sm break-all text-muted-foreground">{user.email}</p>
        </Field>
        <Devices currentSessionId={session.id} />
        <DeleteAccount
          email={user.email}
          signInAgain={
            Date.now() - new Date(session.createdAt).getTime() > DELETE_ACCOUNT_SIGN_IN_AGE
          }
          userId={user.id}
        />
      </div>
    </PageShell>
  )
}

export default Page
