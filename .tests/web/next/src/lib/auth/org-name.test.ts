import { beforeAll, expect, test } from "bun:test"

import { openDom } from "../../../../../dom"

await openDom(async () => Response.json(null))
const { ORG_NAME_COOKIE, clearOrgName, forgetOrgName, readOrgName, writeOrgName } =
  await import("../../../../../../web/next/src/lib/auth/org-name")

const ORG = { id: "org-1", name: "Acme; & Söhne = 100% + 🚀", slug: "acme" }
const SESSION = { id: "session-1", expiresAt: new Date(Date.now() + 60_000) }
const read = () => {
  const pair = document.cookie.split("; ").find((one) => one.startsWith(`${ORG_NAME_COOKIE}=`))
  return pair && decodeURIComponent(pair.slice(ORG_NAME_COOKIE.length + 1))
}

beforeAll(clearOrgName)

test("a name with any sign in it comes back whole, for its own session and active organization", () => {
  writeOrgName(SESSION, ORG)
  expect(readOrgName(read(), { id: "session-1", activeOrganizationId: "org-1" })).toEqual(ORG)
})

test.each([
  ["another session", { id: "session-2", activeOrganizationId: "org-1" }],
  ["another active organization", { id: "session-1", activeOrganizationId: "org-2" }],
  ["no active organization", { id: "session-1", activeOrganizationId: null }],
])("%s gets no name from it", (_, session) => {
  writeOrgName(SESSION, ORG)
  expect(readOrgName(read(), session)).toBeUndefined()
})

test("no cookie and a made-up one hold no name, even with no active organization", () => {
  for (const value of [undefined, "", "%", "null", "{}", "name=Acme&sessionId=session-1&slug=acme"])
    expect(readOrgName(value, { id: "session-1" })).toBeUndefined()
})

test.each(["name", "slug"])("one with no %s holds nothing", (missing) => {
  const saved = new URLSearchParams({ ...ORG, sessionId: "session-1" })
  saved.delete(missing)
  const session = { id: "session-1", activeOrganizationId: ORG.id }
  expect(readOrgName(saved.toString(), session)).toBeUndefined()
})

test("it ends with the session, and a sign-out clears it", () => {
  writeOrgName({ ...SESSION, expiresAt: new Date(Date.now() - 1000) }, ORG)
  expect(read()).toBeFalsy()
  writeOrgName(SESSION, ORG)
  clearOrgName()
  expect(read()).toBeFalsy()
})

test("a log out leaves no name, and no tab saves one until its mark is gone", () => {
  writeOrgName(SESSION, ORG)
  forgetOrgName()
  expect(read()).toBe("signed-out")
  expect(readOrgName(read(), { id: "session-1" })).toBeUndefined()
  writeOrgName(SESSION, ORG)
  expect(read()).toBe("signed-out")
  clearOrgName()
  writeOrgName(SESSION, ORG)
  expect(read()).toContain("Acme")
})
