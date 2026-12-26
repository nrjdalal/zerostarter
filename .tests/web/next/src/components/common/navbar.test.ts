import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

const source = await read("components/common/navbar.tsx")
const navbar = source.slice(source.indexOf("export const Navbar = ("))

describe("navbar session read", () => {
  test("reads the session past the cookie cache, so a session ended elsewhere shows Login", () => {
    expect(navbar).toContain("authClient.getSession({ query: { disableCookieCache: true } })")
    expect(navbar).not.toContain("useSession")
  })

  test("shows Login to a banned account, whose session a ban written by hand keeps", () => {
    expect(navbar).toContain("session?.user && !isBanned(session.user) ?")
  })
})
