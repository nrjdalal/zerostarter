import { expect, test } from "bun:test"

const sidebar = await Bun.file(
  new URL("../../../../../../web/next/src/components/ui/sidebar.tsx", import.meta.url),
).text()

test("the page behind the open mobile sheet is inert, so a screen reader stays in the sheet", () => {
  const wrapper = sidebar.slice(sidebar.indexOf('data-slot="sidebar-wrapper"'))
  expect(wrapper.slice(0, wrapper.indexOf("{...props}"))).toContain(
    "inert={isMobile && openMobile}",
  )
})
