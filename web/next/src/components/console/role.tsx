"use client"

import { ACCESS_ROLE, roleAtLeast } from "@packages/auth/access"
import type { ConsoleRole } from "@packages/auth/access"
import { createContext, use, useMemo } from "react"
import type { ReactNode } from "react"

// The viewer's platform role and id, read once on the server by the console layout and handed to client surfaces so a member's mutating controls are never rendered, and so a control whose every outcome is a refusal is not drawn at all. It decides what to draw, never what is permitted: every gate is enforced again on the API, which is the only place that matters.
type ConsoleViewer = { id: string; role: ConsoleRole }

const ConsoleRoleContext = createContext<ConsoleViewer>({ id: "", role: "user" })

export const ConsoleRoleProvider = ({
  children,
  id,
  role,
}: {
  children: ReactNode
  id: string
  role: ConsoleRole
}) => {
  // Memoized on the values, not the object: the provider sits above the whole shell, so a new identity each render would re-render every console surface that reads it.
  const viewer = useMemo(() => ({ id, role }), [id, role])
  return <ConsoleRoleContext value={viewer}>{children}</ConsoleRoleContext>
}

export const useConsoleRole = () => {
  const viewer = use(ConsoleRoleContext)
  return { viewerId: viewer.id, canWrite: roleAtLeast(viewer.role, ACCESS_ROLE), role: viewer.role }
}
