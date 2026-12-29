export const ORG_NAME_COOKIE = "org-name"

export type Org = { id: string; name: string; slug: string }

// WHY: the cookie is for showing alone, and it ends with the session that it names
export const writeOrgName = (session: { id: string; expiresAt: Date }, { id, name, slug }: Org) => {
  const value = encodeURIComponent(
    new URLSearchParams({ id, sessionId: session.id, name, slug }).toString(),
  )
  document.cookie = `${ORG_NAME_COOKIE}=${value}; path=/; expires=${new Date(session.expiresAt).toUTCString()}; SameSite=Lax`
}

export const clearOrgName = () => {
  document.cookie = `${ORG_NAME_COOKIE}=; path=/; max-age=0; SameSite=Lax`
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
