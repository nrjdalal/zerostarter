import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

describe("SidebarShell modes", () => {
  test("docs mode renders no main of its own, since Fumadocs' DocsLayout inside it is the page's one main", async () => {
    const shell = await read("components/shell/sidebar-shell.tsx")
    const docsMode = shell.slice(
      shell.indexOf('if (mode === "docs")'),
      shell.indexOf("<SidebarAdaptive "),
    )
    expect(docsMode).toContain("<SidebarFloatingTrigger docs />")
    expect(docsMode).not.toContain("<main")
  })
})
