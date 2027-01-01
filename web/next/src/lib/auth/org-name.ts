import { tellOpenTabs } from "@/lib/auth/open-tabs"

export const ORG_NAME_COOKIE = "org-name"

export type Org = { id: string; name: string; slug: string }

const SIGNED_OUT = `${ORG_NAME_COOKIE}=signed-out`

// WHY: the cookie is for showing alone, and it ends with the session that it names
export const writeOrgName = (session: { id: string; expiresAt: Date }, { id, name, slug }: Org) => {
  if (document.cookie.includes(SIGNED_OUT)) return
  const value = encodeURIComponent(
    new URLSearchParams({ id, sessionId: session.id, name, slug }).toString(),
  )
  document.cookie = `${ORG_NAME_COOKIE}=${value}; path=/; expires=${new Date(session.expiresAt).toUTCString()}; SameSite=Lax`
}

export const clearOrgName = () => {
  document.cookie = `${ORG_NAME_COOKIE}=; path=/; max-age=0; SameSite=Lax`
}

// WHY: a list still on its way, here or in another tab, can answer after the log out and would save the name again, so a mark that every tab reads stands in its place for ten seconds
export const forgetOrgName = () => {
  document.cookie = `${SIGNED_OUT}; path=/; max-age=10; SameSite=Lax`
}

// WHY: Back must ask the server for this page. A browser that keeps it gets it back hidden, and loads it again, as does a second Back that stops the first one's load
export const leaveSignedOut = () => {
  forgetOrgName()
  tellOpenTabs(null)
  // WHY: a page with an unload listener is not kept. Chromium, the one with featurePolicy, retires that event and logs an error for it
  if (!("featurePolicy" in document)) window.addEventListener("unload", () => {})
  // WHY: the theme's background is the body's, so the empty page takes it over
  document.documentElement.classList.add("bg-background")
  document.body.hidden = true
  for (const shown of ["pageshow", "popstate"])
    window.addEventListener(shown, () => window.location.reload())
  window.location.assign("/")
}

// WHY: a name saved by another session, or for an organization that is no longer the active one, is never shown
export const readOrgName = (
  value: string | undefined,
  session: { id: string; activeOrganizationId?: string | null },
): Org | undefined => {
  const { id, name, sessionId, slug } = Object.fromEntries(new URLSearchParams(value))
  if (!id || !name || !slug) return undefined
  if (id !== session.activeOrganizationId || sessionId !== session.id) return undefined
  return { id, name, slug }
}
