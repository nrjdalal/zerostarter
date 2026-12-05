import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL(
    "../../../../../../web/next/src/components/shell/sidebar-dropdown-menu.tsx",
    import.meta.url,
  ),
).text()

const content = source.match(/<DropdownMenuContent\b[\s\S]*?>\n/)?.[0] ?? ""

describe("the sidebar footer dropdown", () => {
  test("the trigger's open style keys off data-open, the attribute UI SDK sets on an open trigger", () => {
    expect(source).not.toContain("popup-open")
    expect(source).toContain("data-open:bg-sidebar-accent")
  })

  // WHY: UI SDK writes margin: 0 inline on positioned content, so a margin class never reaches the page.
  test("the content keeps its gap through sideOffset, not a margin class", () => {
    expect(content).not.toMatch(/\b-?m[lrtbxy]?-\d/)
    expect(content).toMatch(/sideOffset=\{isMobile \? 8 : 16\}/)
  })
})
