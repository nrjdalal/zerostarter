import { afterAll, expect, spyOn, test } from "bun:test"

import { openDom, submit } from "../../../../../../../../../dom"
import { fromRoot } from "../../../../../../../../../root"

let answer: () => Promise<Response>

const { createElement, createRoot, flushSync, typeInto } = await openDom(async (url) =>
  /\/(delete-user|sign-out)$/.test(url) ? answer() : Response.json(null),
)
const log = spyOn(console, "error").mockImplementation(() => {})

const { DeleteAccountDialog } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

afterAll(() => log.mockRestore())

const refused = (code: string, message: string) => () =>
  Promise.resolve(Response.json({ code, message }, { status: 403 }))
const HELP = "Ask the site's team to pass it on."

test.each([
  [
    "a refusal of ours shows its own sentence",
    refused("DELETE_REFUSED", "A blocked account can't be deleted."),
    ["A blocked account can't be deleted."],
  ],
  [
    "the only owner also reads what to do",
    refused("ONLY_ORGANIZATION_OWNER", "You are the only owner of Acme."),
    ["You are the only owner of Acme.", HELP],
  ],
  [
    "a library's refusal shows none of its words",
    refused("INVALID_CALLBACK_URL", "Invalid callbackURL"),
    ["Your account was not deleted. Try again."],
  ],
  [
    "a lost call shows none of its words",
    () => Promise.reject(new TypeError("Failed to fetch")),
    ["Your account was not deleted. Try again."],
  ],
])("%s", async (_, reply, words) => {
  answer = reply
  const root = createRoot(document.createElement("div"))
  const props = { userId: "jane", email: "jane@example.com", open: true, signInAgain: false }
  flushSync(() => root.render(createElement(DeleteAccountDialog, { ...props, setOpen: () => {} })))
  typeInto(document.querySelector("form input")!, props.email)
  submit(document.querySelector("form"))
  await new Promise((resolve) => setTimeout(resolve, 50))
  const shown = [...document.querySelectorAll("[data-slot=alert-description]")].map(
    (node) => node.textContent,
  )
  flushSync(() => root.unmount())
  expect(shown).toEqual(words)
})

// WHY: only leaveSignedOut makes the page that is left load again on Back.
test("a deletion and Sign in again both leave by the shared way out", async () => {
  const source = await Bun.file(
    fromRoot(
      "web/next/src/app/(protected)/dashboard/user/settings/components/delete-account-dialog.tsx",
    ),
  ).text()
  expect(source.match(/leaveSignedOut\(\)/g)).toHaveLength(2)
  expect(source).not.toContain("window.location")
})

test.each([
  ["only once the server says so", () => Promise.resolve(Response.json({ success: true })), 1],
  ["not on a refusal", refused("NO", "Internal words"), 0],
  ["not on a lost call", () => Promise.reject(new TypeError("Failed to fetch")), 0],
])("Sign in again leaves the page, %s", async (_, reply, left) => {
  answer = reply
  const assign = spyOn(window.location, "assign").mockImplementation(() => {})
  const root = createRoot(document.createElement("div"))
  const props = { userId: "jane", email: "jane@example.com", open: true, signInAgain: true }
  flushSync(() => root.render(createElement(DeleteAccountDialog, { ...props, setOpen: () => {} })))
  const button = [...document.querySelectorAll("button")].find(
    (node) => node.textContent === "Sign in again",
  )
  button!.click()
  await new Promise((resolve) => setTimeout(resolve, 50))
  const calls = assign.mock.calls.length
  assign.mockRestore()
  flushSync(() => root.unmount())
  expect(calls).toBe(left)
})
