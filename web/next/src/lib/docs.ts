import type { Route } from "next"

import docsConfig from "../../docs.config"
import type { NavGroup, NavNode } from "./nav"

// Single source of truth for docs structure + metadata; the sidebar, meta.json, MDX frontmatter, and existence checks all derive from web/next/docs.config.ts.

// Per-page metadata, stored under the page's URL key (e.g. "/docs/getting-started/architecture"); title/description are synced into the MDX frontmatter.
export type DocsMeta = {
  title: string
  description?: string
  // Sidebar label; defaults to title and is written to frontmatter only when it differs.
  label?: string
}

// One ordered entry in a group: a single-key record keyed by a page URL (value = metadata) or a subgroup label (value = nested items), nestable to any depth.
export type DocsItem = Record<string, DocsMeta | DocsItem[]>

export type DocsCollection = Record<string, DocsItem[]>

// Each collection's content dir mirrors its URL base: docs -> content/docs, console -> content/console/docs.
export type DocsConfig = {
  docs: DocsCollection
  console: DocsCollection
  llmsFullPreamble?: string
}

const OUTLINED = "/docs/getting-started/setup"

const resolveItems = (items: DocsItem[]): NavNode[] => {
  const nodes: NavNode[] = []
  for (const item of items) {
    const entry = Object.entries(item)[0]
    if (!entry) continue
    const [key, value] = entry
    if (Array.isArray(value)) {
      const resolved = resolveItems(value)
      if (resolved.length) nodes.push({ items: resolved, label: key })
    } else {
      nodes.push({
        title: value.label ?? value.title,
        url: key as Route,
        ...(key === OUTLINED && { outline: true }),
      })
    }
  }
  return nodes
}

export const resolveDocsNav = (collection: "console" | "docs"): NavGroup[] => {
  return Object.entries(docsConfig[collection]).map(([label, items]) => ({
    items: resolveItems(items as DocsItem[]),
    label,
  }))
}

// True when the pathname sits inside a docs collection (any "docs" path segment, e.g. /docs/* or /console/docs/*). Single source for the docs-mode UX: offcanvas sidebar + desktop edge tab.
export const isDocsPath = (pathname: string): boolean => {
  return pathname.split("/").includes("docs")
}
