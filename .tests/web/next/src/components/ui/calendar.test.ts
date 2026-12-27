import { expect, test } from "bun:test"

import { openDom } from "../../../../../dom"

const { createElement: h, createRoot, flushSync } = await openDom()

const { Calendar } = await import("../../../../../../web/next/src/components/ui/calendar")

test("the arrow keys move the focus from day to day", async () => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() => root.render(h(Calendar, { defaultMonth: new Date(2026, 0, 1), mode: "single" })))
  const button = (day: number) =>
    [...host.querySelectorAll<HTMLButtonElement>("button[data-day]")].find(
      (el) => el.textContent === String(day),
    )!
  const press = async (key: string) => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    return document.activeElement?.textContent
  }
  flushSync(() => button(14).focus())
  const seen = [await press("ArrowRight"), await press("ArrowDown"), await press("ArrowLeft")]
  flushSync(() => root.unmount())
  host.remove()
  expect(seen).toEqual(["15", "22", "21"])
})
