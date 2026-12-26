import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { watchRest } from "../../../../../../web/next/src/components/marketing/watch-rest"

describe("watchRest", () => {
  let told: boolean[] = []
  let unwatch: () => void

  beforeEach(() => {
    GlobalRegistrator.register()
    jest.useFakeTimers()
    told = []
    unwatch = watchRest((resting) => told.push(resting))
  })

  afterEach(async () => {
    unwatch()
    jest.useRealTimers()
    await GlobalRegistrator.unregister()
  })

  test("rests after 30 s with no sign of a person, and not before", () => {
    jest.advanceTimersByTime(29_999)
    expect(told).toEqual([false])
    jest.advanceTimersByTime(1)
    expect(told).toEqual([false, true])
  })

  test("each sign of a person starts the 30 s again", () => {
    for (const sign of [
      "keydown",
      "pointerdown",
      "pointermove",
      "scroll",
      "visibilitychange",
      "wheel",
    ]) {
      jest.advanceTimersByTime(20_000)
      document.body.dispatchEvent(new Event(sign, { bubbles: true }))
    }
    jest.advanceTimersByTime(29_999)
    expect(told).toEqual([false])
    jest.advanceTimersByTime(1)
    expect(told).toEqual([false, true])
  })

  test("wakes at once on the first sign, and rests again after", () => {
    jest.advanceTimersByTime(30_000)
    dispatchEvent(new Event("pointermove"))
    expect(told).toEqual([false, true, false])
    jest.advanceTimersByTime(30_000)
    expect(told).toEqual([false, true, false, true])
  })

  test("a box that scrolls inside the page counts too", () => {
    const box = document.body.appendChild(document.createElement("div"))
    jest.advanceTimersByTime(30_000)
    box.dispatchEvent(new Event("scroll"))
    expect(told).toEqual([false, true, false])
  })

  test("says nothing after it is left", () => {
    unwatch()
    jest.advanceTimersByTime(60_000)
    dispatchEvent(new Event("pointermove"))
    expect(told).toEqual([false])
  })

  test("says nothing after it is left at rest", () => {
    jest.advanceTimersByTime(30_000)
    unwatch()
    dispatchEvent(new Event("pointermove"))
    expect(told).toEqual([false, true])
  })
})
