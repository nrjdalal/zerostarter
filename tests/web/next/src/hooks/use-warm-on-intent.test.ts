import { describe, expect, test } from "bun:test"

const hook = await Bun.file(
  new URL("../../../../../web/next/src/hooks/use-warm-on-intent.ts", import.meta.url),
).text()

describe("useWarmOnIntent", () => {
  test("a pointer device warms when ForesightJS predicts a click", () => {
    expect(hook).toContain("useForesight<T>")
    expect(hook).toContain("callback: warm")
    expect(hook).toContain("enabled: !touch")
    expect(hook).toContain("return elementRef")
  })

  test("a touch device warms on a timer after load, not from a ForesightJS touch event", () => {
    expect(hook).not.toContain("ForesightManager")
    expect(hook).toContain("(pointer: coarse)")
    expect(hook).toContain("requestIdleCallback")
    expect(hook).toContain("timeout: 1000")
    expect(hook).toContain("setTimeout(warm, 1000)")
    expect(hook).toContain(`window.addEventListener("load", schedule, { once: true })`)
  })

  test("never warms on render, only from a prediction or the timer", () => {
    expect(hook).not.toMatch(/\bwarm\(\)/)
    for (const gone of ["onPointerEnter", "onFocus"]) expect(hook).not.toContain(gone)
  })
})
