import { expect, test } from "bun:test"

const sidebar = await Bun.file(
  new URL("../../../../../../web/next/src/components/ui/sidebar.tsx", import.meta.url),
).text()

test("the page behind the open mobile sheet is inert, so a screen reader stays in the sheet", () => {
  expect(sidebar).toMatch(/<div\s+data-slot="sidebar-wrapper"\s+inert=\{isMobile && openMobile\}/)
})
