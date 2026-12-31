import type { Session } from "@packages/auth"

import { apiClient, apiUrl } from "@/lib/api/client"
import { forwardedHeaders } from "@/lib/auth/forwarded-headers"

const read = async <T>(url: URL): Promise<T | null> => {
  const response = await fetch(url, {
    headers: await forwardedHeaders(),
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 401) return null
  if (!response.ok) throw new Error(`session read failed: ${response.status}`)
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

export const auth = {
  api: {
    getSession: (opts?: { disableCookieCache?: boolean }) => {
      const url = apiClient.auth["get-session"].$url()
      // Bypass the 300s session cookie cache so a just-changed role takes effect immediately (used by the console gate).
      if (opts?.disableCookieCache) url.searchParams.set("disableCookieCache", "true")
      return read<Session>(url)
    },
    // WHY: each session comes with its token, so a page picks what it shows before anything reaches the browser.
    listSessions: () => read<Session["session"][]>(new URL("/api/auth/list-sessions", apiUrl)),
  },
}
