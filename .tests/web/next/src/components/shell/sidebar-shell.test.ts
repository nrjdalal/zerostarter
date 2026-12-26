import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

describe("SidebarShell modes", () => {
  test("docs mode reads no cookie, since every docs page is prerendered whole", async () => {
    const shell = await read("components/shell/sidebar-shell.tsx")
    expect(shell).toContain('mode === "docs" || ')
  })

  test("docs mode renders no main of its own, since Fumadocs' DocsLayout inside it is the page's one main", async () => {
    const shell = await read("components/shell/sidebar-shell.tsx")
    const docsMode = shell.slice(
      shell.indexOf('if (mode === "docs")'),
      shell.indexOf("<SidebarAdaptive "),
    )
    expect(docsMode).toContain("<SidebarFloatingTrigger docs />")
    expect(docsMode).not.toContain("<main")
  })

  test("app mode's sidebar is a navigation landmark named for its area, so its links sit inside one", async () => {
    const shell = await read("components/shell/sidebar-shell.tsx")
    expect(shell).toContain('<SidebarAdaptive role="navigation" aria-label={badge ?? "Dashboard"}>')
    const adaptive = await read("components/shell/sidebar-adaptive.tsx")
    expect(adaptive).toContain("<Sidebar {...props} collapsible={collapsible}>")
  })
})
