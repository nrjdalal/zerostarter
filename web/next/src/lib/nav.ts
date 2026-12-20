import type { features } from "@packages/config/site"
import type { RemixiconComponentType } from "@remixicon/react"
import type { Route } from "next"

export type NavItem = {
  title: string
  url: Route
  // WHY: isActive matches the exact path by default; false also matches the item's child paths
  exact?: boolean
  feature?: keyof typeof features
  icon?: RemixiconComponentType
  outline?: boolean
}

export type NavGroup = { label: string; items: NavNode[] }

export type NavNode = NavGroup | NavItem

export const isNavItem = (node: NavNode): node is NavItem => "url" in node
