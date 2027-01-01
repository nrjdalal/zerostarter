import { afterAll, expect, mock, spyOn, test } from "bun:test"

import { openDom, submit } from "../../../../../../../../../dom"
import { fromRoot, web } from "../../../../../../../../../root"

let answer: () => Promise<Response>

const { createElement, createRoot, flushSync, typeInto } = await openDom(async (url) =>
  /\/(deletions|sign-out)$/.test(url) ? answer() : Response.json(null),
)
const log = spyOn(console, "error").mockImplementation(() => {})

const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { DELETE_ACCOUNT_WAIT } =
  await import("../../../../../../../../../../packages/config/src/limits")
const { dayAndTime } = await import("../../../../../../../../../../web/next/src/lib/time")
const { DeleteAccountDialog } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

afterAll(() => log.mockRestore())

const refresh = mock(() => {})

const open = (more: object) => {
  const root = createRoot(document.createElement("div"))
  const note = { current: null }
  const props = { email: "jane@example.com", note, open: true, setOpen() {}, signInAgain: false }
  const dialog = createElement(DeleteAccountDialog, { ...props, ...more })
  flushSync(() =>
    root.render(createElement(AppRouterContext.Provider, { value: { refresh } }, dialog)),
  )
  return root
}

const refused = (code: string, message: string) => () =>
  Promise.resolve(Response.json({ error: { code, message } }, { status: 403 }))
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
    ["Your request was not sent. Try again."],
  ],
  [
    "a lost call shows none of its words",
    () => Promise.reject(new TypeError("Failed to fetch")),
    ["Your request was not sent. Try again."],
  ],
])("%s", async (_, reply, words) => {
  answer = reply
  const root = open({})
  typeInto(document.querySelector("form input")!, "jane@example.com")
  submit(document.querySelector("form"))
  await new Promise((resolve) => setTimeout(resolve, 50))
  const shown = [...document.querySelectorAll("[data-slot=alert-description]")].map(
    (node) => node.textContent,
  )
  flushSync(() => root.unmount())
  expect(shown).toEqual(words)
})

test("the dialog names the time in the person's own zone, and a request that is taken draws the page anew", async () => {
  const setOpen = mock(() => {})
  const deleteAt = new Date(Date.now() + DELETE_ACCOUNT_WAIT)
  answer = () => Promise.resolve(Response.json({ data: { deleteAt } }))
  refresh.mockClear()
  const root = open({ setOpen })
  // WHY: the minute can pass between the two clocks.
  const times = [0, 60_000].map((late) => dayAndTime(new Date(deleteAt.getTime() - late)))
  const shown = document.querySelector("[data-slot=dialog-description] span")!.textContent!
  typeInto(document.querySelector("form input")!, "JANE@example.com ")
  submit(document.querySelector("form"))
  await new Promise((resolve) => setTimeout(resolve, 50))
  flushSync(() => root.unmount())
  expect(times).toContain(shown)
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(setOpen.mock.calls).toEqual([[false]] as never)
})

// WHY: only leaveSignedOut makes the page that is left load again on Back.
test("Sign in again leaves by the shared way out", async () => {
  const source = await Bun.file(
    fromRoot(
      "web/next/src/app/(protected)/dashboard/user/settings/components/delete-account-dialog.tsx",
    ),
  ).text()
  expect(source.match(/leaveSignedOut\(\)/g)).toHaveLength(1)
  expect(source).not.toContain("window.location")
})

test.each([
  ["only once the server says so", () => Promise.resolve(Response.json({ success: true })), 1],
  ["not on a refusal", refused("NO", "Internal words"), 0],
  ["not on a lost call", () => Promise.reject(new TypeError("Failed to fetch")), 0],
])("Sign in again leaves the page, %s", async (_, reply, left) => {
  answer = reply
  const assign = spyOn(window.location, "assign").mockImplementation(() => {})
  const root = open({ signInAgain: true })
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
