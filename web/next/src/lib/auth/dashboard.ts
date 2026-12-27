import { isBanned } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import { apiUrl } from "@/lib/api/client"
import { auth } from "@/lib/auth"
import { config } from "@/lib/config"

export const assertDashboardAccess = cache(async () => {
  const session = await auth.api.getSession({ disableCookieCache: true })

  if (!session?.user) redirect("/?error=signed_out")
  if (isBanned(session.user)) redirect("/?error=BANNED_USER")

  if (features.organizations && !session.session.activeOrganizationId) {
    const cookieStore = await cookies()
    const lastOrgId = cookieStore.get(`last-active-org_${session.user.id}`)?.value
    if (lastOrgId) {
      const url = `${apiUrl}/api/auth/organization/set-active`
      const reqHeaders = Object.fromEntries((await headers()).entries())
      try {
        const response = await fetch(url, {
          body: JSON.stringify({ organizationId: lastOrgId }),
          headers: { ...reqHeaders, "content-type": "application/json", origin: config.app.url },
          method: "POST",
        })
        if (!response.ok) {
          // oxlint-disable-next-line no-console
          console.error(
            `failed to restore active organization: ${response.status} ${response.statusText}`,
          )
        }
      } catch (error) {
        // oxlint-disable-next-line no-console
        console.error("failed to restore active organization", error)
      }
    }
  }

  return session
})
