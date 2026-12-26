import { afterAll, expect, jest, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { MarketingBackdrops } =
  await import("../../../../../../web/next/src/components/marketing/marketing-backdrops")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  jest.useRealTimers()
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

test("the landing page is marked at rest after 30 s idle, until the next input or until it is left", () => {
  jest.useFakeTimers()
  const resting = () => document.documentElement.hasAttribute("data-resting")
  const root = createRoot(document.createElement("div"))
  flushSync(() => root.render(createElement(MarketingBackdrops)))
  expect(resting()).toBe(false)
  flushSync(() => jest.advanceTimersByTime(30_000))
  expect(resting()).toBe(true)
  flushSync(() => dispatchEvent(new Event("pointermove")))
  expect(resting()).toBe(false)
  flushSync(() => jest.advanceTimersByTime(30_000))
  flushSync(() => root.unmount())
  expect(resting()).toBe(false)
})
