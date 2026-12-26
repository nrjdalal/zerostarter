import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const sidebar = await Bun.file(fromRoot("web/next/src/components/ui/sidebar.tsx")).text()

test("the page behind the open mobile sheet is inert, so a screen reader stays in the sheet", () => {
  const wrapper = sidebar.slice(sidebar.indexOf('data-slot="sidebar-wrapper"'))
  expect(wrapper.slice(0, wrapper.indexOf("{...props}"))).toContain(
    "inert={isMobile && openMobile}",
  )
})

test("a collapsed group label lets the pointer through to the icon it sits over", () => {
  const label = sidebar.slice(sidebar.indexOf("const SidebarGroupLabel"))
  const classes = label.match(/"flex h-8 shrink-0[^"]*"/)?.[0] ?? ""
  expect(classes).toContain("group-data-[collapsible=icon]:opacity-0")
  expect(classes).toContain("group-data-[collapsible=icon]:pointer-events-none")
})
