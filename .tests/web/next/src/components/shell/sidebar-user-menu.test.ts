import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(
  fromRoot("web/next/src/components/shell/sidebar-user-menu.tsx"),
).text()

test("log out leaves with a full page load, so Back shows no signed-in page, only once the server says so, and else says that the person is still signed in", () => {
  expect(source).toContain('if (data) return window.location.assign("/")')
  expect(source).toContain("errorText(error, STILL_SIGNED_IN)")
})
