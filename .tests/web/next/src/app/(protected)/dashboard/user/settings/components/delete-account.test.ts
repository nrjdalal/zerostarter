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
