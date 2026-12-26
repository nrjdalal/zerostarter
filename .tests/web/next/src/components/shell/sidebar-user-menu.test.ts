import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(
  fromRoot("web/next/src/components/shell/sidebar-user-menu.tsx"),
).text()

const logOut = source.slice(source.indexOf("authClient.signOut()"), source.indexOf("Log out"))

describe("sidebar log out", () => {
  test("leaves with a full page load, so Back cannot show the signed-in page from the client cache", () => {
    expect(logOut).toContain('window.location.assign("/")')
    expect(logOut).not.toContain("router.push")
  })

  test("leaves only once the server says so, and else says that the person is still signed in", () => {
    expect(logOut).toContain('if (result?.data) return window.location.assign("/")')
    expect(logOut).toContain("You are still signed in. Try again.")
  })
})
