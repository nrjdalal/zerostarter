import { beforeEach, expect, spyOn, test } from "bun:test"

import { openDom } from "../../../../../../../../../dom"
import { probe } from "../../../../../../../../../probe"
import { fromRoot, web } from "../../../../../../../../../root"

let answer: () => Promise<Response>
let sent: string[] = []

const { createElement, createRoot, flushSync } = await openDom(async (url, init) => {
  sent.push(`${init?.method} ${new URL(url).pathname}`)
  await Bun.sleep(20)
  return answer()
})
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { toast } = await import("../../../../../../../../../../web/next/src/components/ui/toast")
const { dayAndTime } = await import("../../../../../../../../../../web/next/src/lib/time")
const { PendingDeletionContext } =
  await import("../../../../../../../../../../web/next/src/components/dashboard/pending-deletion")
const { DeleteAccount } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/delete-account")

const TIME = "2027-01-02T10:10:00.000Z"
const refused = (status: number, code: string, message: string) => () =>
  Promise.resolve(Response.json({ error: { code, message } }, { status }))

beforeEach(() => {
  sent = []
})

test.each([
  ["a kept account", () => Promise.resolve(Response.json({ data: { deleteAt: null } })), [], 1],
  [
    "an admin who acts as that person",
    refused(403, "DELETE_REFUSED", "Only this person can keep their account."),
    ["Only this person can keep their account."],
    0,
  ],
  [
    "too many tries",
    refused(429, "TOO_MANY_REQUESTS", "Too many tries. Wait a minute."),
    ["Too many tries. Wait a minute."],
    0,
  ],
  ["a sign-in that ended", refused(401, "UNAUTHORIZED", "Signed out. Sign in again."), [], 1],
  [
    "a fault of ours",
    refused(500, "INTERNAL_SERVER_ERROR", "Something went wrong. Try again."),
    ["Your request was not cancelled. Try again."],
    0,
  ],
  [
    "a lost call",
    () => Promise.reject(new TypeError("Failed to fetch")),
    ["Your request was not cancelled. Try again."],
    0,
  ],
])("%s: one press, one call, its own words", async (_, reply, words, refreshed) => {
  answer = reply
  let refreshes = 0
  using add = spyOn(toast, "add").mockImplementation(() => "")
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const router = { refresh: () => refreshes++ }
  const props = { email: "jane@example.com", signInAgain: false, deleteAt: TIME }
  const section = createElement(DeleteAccount, props)
  const layout = createElement(PendingDeletionContext, { value: true }, section)
  const page = createElement(QueryClientProvider, { client: new QueryClient() }, layout)
  flushSync(() => root.render(createElement(AppRouterContext.Provider, { value: router }, page)))
  expect(host.querySelector("p")!.textContent).toBe(`Your account goes on ${dayAndTime(TIME)}.`)
  const button = host.querySelector("button")!
  button.click()
  await Bun.sleep(1)
  // WHY: the words stay as they are during the call, so the button keeps its width.
  expect(button.textContent).toBe("Keep my account")
  button.click()
  await Bun.sleep(50)
  expect(sent).toEqual(["DELETE /api/deletions"])
  expect(add.mock.calls.map(([{ title }]) => title as string)).toEqual(words)
  expect(refreshes).toBe(refreshed)
  flushSync(() => root.unmount())
  host.remove()
})

// WHY: a mock of the limits would reach every other test file, so this runs in a process of its own.
const PROBE = `
import { mock } from "bun:test"
import { GlobalRegistrator } from "@happy-dom/global-registrator"

const limits = await import("@packages/config/limits")
mock.module("@packages/config/limits", () => ({ ...limits, DELETE_ACCOUNT_WAIT: 48 * 60 * 60 * 1000 }))
GlobalRegistrator.register({ url: "http://localhost:3000" })
const { createElement } = await import("react")
const { flushSync } = await import("react-dom")
const { createRoot } = await import("react-dom/client")
const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime")
const { DeleteAccountDialog } = await import("./src/app/(protected)/dashboard/user/settings/components/delete-account-dialog")
const { dayAndTime } = await import("./src/lib/time")

const props = { email: "jane@example.com", signInAgain: false }
const read = (node, selector) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() => root.render(createElement(AppRouterContext.Provider, { value: {} }, node)))
  const text = document.querySelector(selector).textContent
  flushSync(() => root.unmount())
  return text
}
const before = dayAndTime(new Date(Date.now() + 48 * 60 * 60 * 1000))
const dialog = read(createElement(DeleteAccountDialog, { ...props, open: true, setOpen() {} }), "[data-slot=dialog-description] span")
const after = dayAndTime(new Date(Date.now() + 48 * 60 * 60 * 1000))
console.log(JSON.stringify([before, after].includes(dialog)))
process.exit()
`

test("the wait is one value, and the time in the dialog is counted from it", async () => {
  const { answer } = await probe(PROBE, {}, "web/next")
  expect(answer).toBe(true)
})
