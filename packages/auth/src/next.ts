import { features } from "@packages/config/site"
import { env } from "@packages/env/web-next"
import { cookies, headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"

import { isBanned, reachesConsole } from "@/access"
import type { ConsoleRole } from "@/access"
import type { Session } from "@/index"

const apiUrl = env.INTERNAL_API_URL ?? env.NEXT_PUBLIC_API_URL

export const getSession = async (opts?: { disableCookieCache?: boolean }) => {
  const url = new URL(`${apiUrl}/api/auth/get-session`)
  if (opts?.disableCookieCache) url.searchParams.set("disableCookieCache", "true")
  const response = await fetch(url, {
    headers: Object.fromEntries((await headers()).entries()),
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 401) return null
  if (!response.ok) throw new Error(`session read failed: ${response.status}`)
  const text = await response.text()
  if (!text) return null
  return JSON.parse(text) as Session | null
}

// WHY: cached per render pass, since the layout and the page both gate and each read is a round trip to the API
export const getConsoleSession = cache(async () => {
  const session = await getSession({ disableCookieCache: true })
  if (!session || !reachesConsole(session.user)) return null
  return session
})

// WHY: notFound, never a redirect, and layouts and pages render in parallel, so each one calls this itself
export const assertConsoleAccess = async (minimum: ConsoleRole = "member") => {
  const session = await getConsoleSession()
  if (!session || !reachesConsole(session.user, minimum)) {
    notFound()
  }
  return session
}

export const assertDashboardAccess = cache(async () => {
  const session = await getSession({ disableCookieCache: true })

  if (!session?.user || isBanned(session.user)) redirect("/")

  if (features.organizations && !session.session.activeOrganizationId) {
    const cookieStore = await cookies()
    const lastOrgId = cookieStore.get(`last-active-org_${session.user.id}`)?.value
    if (lastOrgId) {
      const url = `${apiUrl}/api/auth/organization/set-active`
      const reqHeaders = Object.fromEntries((await headers()).entries())
      try {
        const response = await fetch(url, {
          body: JSON.stringify({ organizationId: lastOrgId }),
          headers: {
            ...reqHeaders,
            "content-type": "application/json",
            origin: env.NEXT_PUBLIC_APP_URL,
          },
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
