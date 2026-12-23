import { afterAll, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement, useState } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
const { AddRuleDialog } =
  await import("../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/add-rule-dialog")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

test.each([
  { name: "254 characters passes", shown: undefined, value: `@${"a".repeat(249)}.com` },
  {
    name: "255 characters is refused, and the input never cuts it",
    shown: "Enter a rule of at most 254 characters.",
    value: `@${"a".repeat(250)}.com`,
  },
])("an allowlist rule of $name", async ({ value, shown }) => {
  const fetch = spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"))
  const root = createRoot(document.createElement("div"))
  const props = { onAdded: () => {}, open: true, setOpen: () => {} }
  flushSync(() => root.render(createElement(AddRuleDialog, props)))
  const input = document.querySelector<HTMLInputElement>("[name=value]")!
  // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
  flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })))
  document
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  await new Promise((resolve) => setTimeout(resolve))
  const cuts = input.hasAttribute("maxlength")
  const error = document.querySelector("[role=alert]")?.textContent
  flushSync(() => root.unmount())
  fetch.mockRestore()
  expect(cuts).toBe(false)
  expect(error).toBe(shown)
})

test("a dialog closed during a send and opened again sends nothing more", async () => {
  let sends = 0
  const { fetch } = globalThis
  globalThis.fetch = Object.assign(
    () => {
      sends++
      return new Promise<Response>(() => {})
    },
    { preconnect: () => {} },
  )
  const Trial = () => {
    const [open, setOpen] = useState(true)
    return [
      createElement("button", { id: "again", key: "again", onClick: () => setOpen(true) }),
      createElement(AddRuleDialog, { key: "dialog", onAdded: () => {}, open, setOpen }),
    ]
  }
  const host = document.body.appendChild(document.createElement("div"))
  const page = createRoot(host)
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
  const send = async () => {
    document
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  const type = () => {
    const input = document.querySelector<HTMLInputElement>("[name=value]")!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      input,
      "@one.com",
    )
    flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })))
  }
  flushSync(() => page.render(createElement(Trial)))
  type()
  await send()
  const cancel = [...document.querySelectorAll("button")].find((el) => el.textContent === "Cancel")!
  flushSync(() => cancel.click())
  await settle()
  flushSync(() => document.querySelector<HTMLButtonElement>("#again")!.click())
  await settle()
  type()
  await send()
  flushSync(() => page.unmount())
  host.remove()
  globalThis.fetch = fetch
  expect(sends).toBe(1)
})
