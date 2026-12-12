import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/ui/sidebar.tsx", import.meta.url),
).text()

test("a collapsed group label lets the pointer through to the icon it sits over", () => {
  const label = source.slice(source.indexOf("const SidebarGroupLabel"))
  const classes = label.match(/"flex h-8 shrink-0[^"]*"/)?.[0] ?? ""
  expect(classes).toContain("group-data-[collapsible=icon]:opacity-0")
  expect(classes).toContain("group-data-[collapsible=icon]:pointer-events-none")
})
