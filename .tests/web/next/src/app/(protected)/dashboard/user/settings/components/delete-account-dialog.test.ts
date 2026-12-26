import { afterAll, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

let answer: () => Promise<Response>

// WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the dialog's import.
const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    (url: string | URL | Request) =>
      /\/(delete-user|sign-out)$/.test(String(url))
        ? answer()
        : Promise.resolve(Response.json(null)),
    { preconnect: globalThis.fetch.preconnect },
  ),
)
const log = spyOn(console, "error").mockImplementation(() => {})

const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
const { DeleteAccountDialog } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  fetch.mockRestore()
  log.mockRestore()
  await GlobalRegistrator.unregister()
})

const refused = (code: string, message: string) => () =>
  Promise.resolve(Response.json({ code, message }, { status: 403 }))
const HELP = "An organization needs an owner. Ask the people who run this site to pass it on."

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
  const input = document.querySelector<HTMLInputElement>("form input")!
  // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
    input,
    props.email,
  )
  input.dispatchEvent(new Event("input", { bubbles: true }))
  document
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  await new Promise((resolve) => setTimeout(resolve, 50))
  const shown = [...document.querySelectorAll("[data-slot=alert-description]")].map(
    (node) => node.textContent,
  )
  flushSync(() => root.unmount())
  expect(shown).toEqual(words)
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
