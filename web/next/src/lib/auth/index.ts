import type { Session } from "@packages/auth"

import { apiClient } from "@/lib/api/client"
import { forwardedHeaders } from "@/lib/auth/forwarded-headers"

export const auth = {
  api: {
    getSession: async (opts?: { disableCookieCache?: boolean }) => {
      const url = apiClient.auth["get-session"].$url()
      // Bypass the 300s session cookie cache so a just-changed role takes effect immediately (used by the console gate).
      if (opts?.disableCookieCache) url.searchParams.set("disableCookieCache", "true")
      const response = await fetch(url, {
        headers: await forwardedHeaders(),
        signal: AbortSignal.timeout(5000),
      })
      if (response.status === 401) return null
      if (!response.ok) throw new Error(`session read failed: ${response.status}`)
      const text = await response.text()
      if (!text) return null
      return JSON.parse(text) as Session | null
    },
  },
}
