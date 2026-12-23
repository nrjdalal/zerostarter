import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement: h } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
const { Calendar } = await import("../../../../../../web/next/src/components/ui/calendar")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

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
