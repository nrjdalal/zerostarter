import { describe, expect, test } from "bun:test"

const app = new URL("../../../../../../../web/next/src/", import.meta.url).pathname
const read = (path: string) => Bun.file(`${app}${path}`).text()

describe("web/next/src/app/(content)/docs/layout.tsx", () => {
  test("the docs sidebar is a navigation landmark, so its links sit inside one", async () => {
    const layout = await read("app/(content)/docs/layout.tsx")
    const sidebar = layout.match(/<Sidebar\s([^>]*)>/)?.[1] ?? ""
    expect(sidebar).toContain('role="navigation"')
    expect(sidebar).toContain('aria-label="Docs"')
    const ui = await read("components/ui/sidebar.tsx")
    expect(ui).toMatch(/data-slot="sidebar-container"[^>]*\{\.\.\.props\}/)
  })
})
