import type { ConsoleRole } from "@packages/auth/access"
import type { features } from "@packages/config/site"
import {
  RiBookLine,
  RiGroupLine,
  RiHistoryLine,
  RiMailLine,
  RiShieldKeyholeLine,
} from "@remixicon/react"
import type { RemixiconComponentType } from "@remixicon/react"
import type { Route } from "next"

type AppRoute = {
  title: string
  path: Route
  feature?: keyof typeof features
  nav?: { group: string; icon: RemixiconComponentType }
  role: ConsoleRole
}

// WHY: roles are literals, not ACCESS_ROLE, so the end-to-end suite imports this file with no package built; the page contract test fails a role its page does not gate on.
// KEEP ORDER: the console nav shows its groups, and the pages in each, in this order
export const routes: AppRoute[] = [
  {
    title: "Documentation",
    feature: "internalDocs",
    nav: { group: "Getting Started", icon: RiBookLine },
    path: "/console/docs" as Route,
    role: "member",
  },
  // WHY: who may reach the console and what they may do there is an admin concern; a member's console is the shell and the docs, and hiding is cosmetic, so the pages and the API enforce the same rung.
  {
    title: "Users",
    nav: { group: "Access", icon: RiGroupLine },
    path: "/console/users",
    role: "admin",
  },
  {
    title: "Allowlist",
    feature: "allowlist",
    nav: { group: "Access", icon: RiShieldKeyholeLine },
    path: "/console/allowlist",
    role: "admin",
  },
  // WHY: addresses of people who asked to be told sit behind the rung of the pages that show a member's address; its own group rather than a third Access page, since nobody listed here has access to anything.
  {
    title: "Signups",
    feature: "waitlist",
    nav: { group: "Waitlist", icon: RiMailLine },
    path: "/console/waitlist",
    role: "admin",
  },
  // WHY: it names who changed whose account, so it sits behind the rung of the changes themselves.
  {
    title: "Activity",
    nav: { group: "History", icon: RiHistoryLine },
    path: "/console/activity",
    role: "admin",
  },
  { title: "Console", path: "/console", role: "member" },
  { title: "Dashboard", path: "/dashboard", role: "user" },
  { title: "Settings", path: "/dashboard/user/settings", role: "user" },
  { title: "Devices", path: "/dashboard/user/settings/devices", role: "user" },
]
