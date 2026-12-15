import { describe, expect, test } from "bun:test"

const WEB = new URL("../../../../../../web/next/src/", import.meta.url)
const read = (path: string) => Bun.file(new URL(path, WEB)).text()

describe("SidebarShell modes", () => {
  test("the docs layout takes the shell in docs mode instead of its own copy of the chrome", async () => {
    const docs = await read("app/(content)/docs/layout.tsx")
    expect(docs).toMatch(/<SidebarShell\s+mode="docs"/)
    expect(docs).not.toContain("<SidebarProvider")
  })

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
    expect(adaptive).toContain("<Sidebar collapsible={collapsible} {...props}>")
  })

  test("the floating trigger takes its docs placement from the shell, not from the URL", async () => {
    const trigger = await read("components/shell/sidebar-floating-trigger.tsx")
    expect(trigger).not.toContain("usePathname")
  })
})
