import { expect, spyOn, test } from "bun:test"

import { openDom, submit } from "../../../../../../../../../dom"
import { web } from "../../../../../../../../../root"

const { createElement, createRoot, flushSync, typeInto } = await openDom()

const { useState } = await import(web.resolve("react"))
const { AddRuleDialog } =
  await import("../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/add-rule-dialog")

test.each([
  { name: "254 characters passes", shown: undefined, value: `@${"a".repeat(249)}.com` },
  {
    name: "255 characters is refused, and the input never cuts it",
    shown: "Use 254 characters or fewer.",
    value: `@${"a".repeat(250)}.com`,
  },
])("an allowlist rule of $name", async ({ value, shown }) => {
  const fetch = spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"))
  const root = createRoot(document.createElement("div"))
  const props = { onAdded: () => {}, open: true, setOpen: () => {} }
  flushSync(() => root.render(createElement(AddRuleDialog, props)))
  const input = document.querySelector("[name=value]")!
  typeInto(input, value)
  submit(document.querySelector("form"))
  await new Promise((resolve) => setTimeout(resolve))
  const cuts = input.hasAttribute("maxlength")
  const error = document.querySelector("[role=alert]")?.textContent
  flushSync(() => root.unmount())
  fetch.mockRestore()
  expect(cuts).toBe(false)
  expect(error).toBe(shown)
})

test("a dialog closed during a send and opened again sends nothing more", async () => {
  const fetch = spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}))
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
    submit(document.querySelector("form"))
    await settle()
  }
  const type = () => typeInto(document.querySelector("[name=value]")!, "@one.com")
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
  const sends = fetch.mock.calls.length
  fetch.mockRestore()
  expect(sends).toBe(1)
})
