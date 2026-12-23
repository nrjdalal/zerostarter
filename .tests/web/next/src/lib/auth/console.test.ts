import { afterAll, expect, spyOn, test } from "bun:test"

import { ACCESS_ROLE } from "../../../../../../packages/auth/src/access"
import { auth } from "../../../../../../web/next/src/lib/auth"
import { consoleMetadata } from "../../../../../../web/next/src/lib/auth/console"

const getSession = spyOn(auth.api, "getSession")
const metadata = { title: "Users" }

afterAll(() => {
  getSession.mockRestore()
})

test("a console page's title follows its rung", async () => {
  for (const [role, member, access] of [
    ["user", {}, {}],
    ["member", metadata, {}],
    ["admin", metadata, metadata],
  ] as const) {
    getSession.mockResolvedValue({ user: { role } } as never)
    expect(await consoleMetadata(metadata)(), role).toEqual(member)
    expect(await consoleMetadata(metadata, ACCESS_ROLE)(), role).toEqual(access)
  }
})

test("a session read that fails leaves the error page the site's own title", async () => {
  getSession.mockRejectedValue(new Error("the API is down"))
  expect(await consoleMetadata(metadata)()).toEqual({})
})
