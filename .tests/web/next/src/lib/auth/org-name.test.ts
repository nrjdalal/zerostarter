import { beforeAll, expect, spyOn, test } from "bun:test"

import { openDom } from "../../../../../dom"

await openDom(async () => Response.json(null))
const { ORG_NAME_COOKIE, clearOrgName, forgetOrgName, leaveSignedOut, readOrgName, writeOrgName } =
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

test("a page left by a log out hides before it leaves, and loads again at each Back that shows it", () => {
  const assign = spyOn(window.location, "assign").mockImplementation(() =>
    expect(document.body.hidden).toBe(true),
  )
  const reload = spyOn(window.location, "reload").mockImplementation(() => {})
  const listen = spyOn(window, "addEventListener")
  leaveSignedOut()
  expect(listen).toHaveBeenCalledWith("unload", expect.any(Function))
  expect(read()).toBe("signed-out")
  expect(assign).toHaveBeenCalledWith("/")
  expect(document.documentElement.className).toContain("bg-background")
  expect(reload).not.toHaveBeenCalled()
  window.dispatchEvent(new Event("pageshow"))
  expect(reload).toHaveBeenCalledTimes(1)
  window.dispatchEvent(new Event("popstate"))
  expect(reload).toHaveBeenCalledTimes(2)
})

test("a browser that retires unload gets no listener for it", () => {
  spyOn(window.location, "assign").mockImplementation(() => {})
  const listen = spyOn(window, "addEventListener")
  listen.mockClear()
  Object.defineProperty(document, "featurePolicy", { configurable: true, value: {} })
  leaveSignedOut()
  Reflect.deleteProperty(document, "featurePolicy")
  expect(listen.mock.calls.map(([name]) => name)).toEqual(["pageshow", "popstate"])
})
