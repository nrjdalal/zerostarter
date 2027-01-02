import { isBanned, isClosed } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { cookies } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"

import { apiUrl } from "@/lib/api/client"
import { auth } from "@/lib/auth"
import { forwardedHeaders } from "@/lib/auth/forwarded-headers"
import { config } from "@/lib/config"

export const assertSignedIn = cache(async () => {
  const session = await auth.api.getSession({ disableCookieCache: true })

  if (!session?.user) redirect("/?error=signed_out")
  if (isBanned(session.user)) redirect("/?error=BANNED_USER")
  if (isClosed(session.user)) redirect("/?error=ACCOUNT_DELETED")

  if (features.organizations && !session.session.activeOrganizationId) {
    const cookieStore = await cookies()
    const lastOrgId = cookieStore.get(`last-active-org_${session.user.id}`)?.value
    if (lastOrgId) {
      const url = `${apiUrl}/api/auth/organization/set-active`
      const reqHeaders = await forwardedHeaders()
      reqHeaders.set("content-type", "application/json")
      reqHeaders.set("origin", config.app.url)
      try {
        const response = await fetch(url, {
          body: JSON.stringify({ organizationId: lastOrgId }),
          headers: reqHeaders,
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

// WHY: Next sends a page beside its layout even when the layout leaves it out, so with no name the page ends here, and the layout asks for one at the same address.
export const assertDashboardAccess = async () => {
  const session = await assertSignedIn()
  if (!session.user.name) notFound()
  return session
}
