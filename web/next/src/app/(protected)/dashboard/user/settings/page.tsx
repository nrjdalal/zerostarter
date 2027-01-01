import { DELETE_ACCOUNT_SIGN_IN_AGE } from "@packages/config/limits"
import { cn } from "cn"
import type { Metadata } from "next"
import Link from "next/link"

import { DeleteAccount } from "@/app/(protected)/dashboard/user/settings/components/delete-account"
import { NameForm } from "@/app/(protected)/dashboard/user/settings/components/name-form"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { buttonVariants } from "@/components/ui/button"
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
        <Link
          href="/dashboard/user/settings/devices"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
        >
          Devices
        </Link>
        <DeleteAccount
          deleteAt={user.deleteAt}
          email={user.email}
          signInAgain={
            Date.now() - new Date(session.createdAt).getTime() > DELETE_ACCOUNT_SIGN_IN_AGE
          }
        />
      </div>
    </PageShell>
  )
}

export default Page
