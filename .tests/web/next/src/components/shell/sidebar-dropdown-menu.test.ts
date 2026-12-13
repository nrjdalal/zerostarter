import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL(
    "../../../../../../web/next/src/components/shell/sidebar-dropdown-menu.tsx",
    import.meta.url,
  ),
).text()

describe("sidebar dropdown menu", () => {
  test("unmounts its popup at once on a link item press, so a page kept hidden after the click cannot replay the close on return", () => {
    const root = source.slice(
      source.indexOf("<DropdownMenu"),
      source.indexOf("<DropdownMenuTrigger"),
    )
    expect(root).toContain("actionsRef={actionsRef}")
    expect(root).toContain('"item-press"')
    expect(root).toContain('.closest("a")')
    expect(root).toContain("actionsRef.current?.unmount()")
    expect(source).not.toContain("useEffect")
  })
})
