import { afterEach, expect, jest, test } from "bun:test"

import { openDom } from "../../../../../dom"

const { createElement, createRoot, flushSync } = await openDom()
const { MarketingBackdrops } =
  await import("../../../../../../web/next/src/components/marketing/marketing-backdrops")

afterEach(() => {
  jest.useRealTimers()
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
