import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const sidebar = await Bun.file(fromRoot("web/next/src/components/docs/sidebar.tsx")).text()
const search = sidebar.slice(sidebar.indexOf("export const DocsSearch"))

test("the search trigger is a button that announces its dialog, so Enter and Space open it", () => {
  expect(search).toContain("<Button")
  expect(search).toContain('aria-haspopup="dialog"')
  expect(search).not.toContain("<SidebarInput")
  expect(search).not.toContain("readOnly")
})
