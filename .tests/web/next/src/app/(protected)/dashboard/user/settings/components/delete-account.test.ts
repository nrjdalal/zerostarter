import { expect, test } from "bun:test"

import { probe } from "../../../../../../../../../probe"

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
const { DeleteAccount } = await import("./src/app/(protected)/dashboard/user/settings/components/delete-account")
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
const settings = read(createElement(DeleteAccount, props), "section p")
const before = dayAndTime(new Date(Date.now() + 48 * 60 * 60 * 1000))
const dialog = read(createElement(DeleteAccountDialog, { ...props, open: true, setOpen() {} }), "[data-slot=dialog-description] span")
const after = dayAndTime(new Date(Date.now() + 48 * 60 * 60 * 1000))
console.log(JSON.stringify({ dialog: [before, after].includes(dialog), settings }))
process.exit()
`

test("the wait is one value: Settings and the dialog both read it", async () => {
  const { answer } = await probe(PROBE, {}, "web/next")
  expect(answer).toEqual({
    dialog: true,
    settings: "Your account goes 48 hours after you ask. Until then you can keep it.",
  })
})
