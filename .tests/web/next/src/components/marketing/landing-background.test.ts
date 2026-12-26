import { afterAll, describe, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { cellsNear, LandingBackground } =
  await import("../../../../../../web/next/src/components/marketing/landing-background")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const CELL = 80
const RADIUS = 192
const grid = { cols: 19, rows: 60 }

const byHand = (x: number, y: number, { cols, rows } = grid) =>
  Array.from({ length: cols * rows }, (_, index) => index).filter((index) => {
    const cx = ((index % cols) + 0.5) * CELL
    const cy = (Math.floor(index / cols) + 0.5) * CELL
    return Math.hypot(x - cx, y - cy) < RADIUS
  })

describe("cellsNear", () => {
  test("finds the same icons as a look at every icon of the page", () => {
    for (let x = -300; x <= 1900; x += 37)
      for (let y = -300; y <= 5100; y += 143)
        expect(cellsNear(x, y, grid).map((cell) => cell.index)).toEqual(byHand(x, y))
  })

  test("touches a few icons however long the page is", () => {
    const counts = [60, 6000].map((rows) => cellsNear(700, 2000, { cols: 19, rows }).length)
    expect(counts[0]).toBeLessThanOrEqual(25)
    expect(counts[1]).toBe(counts[0])
  })
})

test("only the icons near the mouse are lit, and those it has left go out", async () => {
  const ask = spyOn(window, "requestAnimationFrame").mockImplementation((asked) => {
    asked(0)
    return 1 as never
  })
  const page = document.createElement("main")
  Object.defineProperty(page, "scrollHeight", { value: 4000 })
  const root = createRoot(page)
  try {
    flushSync(() => root.render(createElement(LandingBackground)))
    const layer = page.firstElementChild!
    while (!layer.childElementCount) await Bun.sleep(1)
    layer.getBoundingClientRect = () => new DOMRect(0, -1000)
    const icons = Array.from(layer.children) as HTMLElement[]
    const cols = Math.ceil(window.innerWidth / CELL) + 1
    for (const [clientX, clientY] of [
      [440, 320],
      [470, 320],
      [900, 700],
    ]) {
      window.dispatchEvent(new MouseEvent("mousemove", { clientX, clientY }))
      const lit = icons.flatMap((icon, index) => (Number(icon.style.opacity) > 0 ? [index] : []))
      expect(lit).toEqual(byHand(clientX, clientY + 1000, { cols, rows: icons.length / cols }))
    }
    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 470, clientY: 320 }))
    expect(icons.at(-1)!.style.transform).toBe("")
    expect(icons[16 * cols + 5].style.transform).toMatch(/^translate\(10\.\d+px, 0px\) scale\(2\.0/)
  } finally {
    flushSync(() => root.unmount())
    ask.mockRestore()
  }
})

test("a frame that waits while the page gets shorter reaches no icon that is gone", async () => {
  let frame: FrameRequestCallback | undefined
  const ask = spyOn(window, "requestAnimationFrame").mockImplementation((asked) => {
    frame = asked
    return 1 as never
  })
  const cancel = spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
    frame = undefined
  })
  let resized = () => {}
  const observer = globalThis.ResizeObserver
  globalThis.ResizeObserver = class extends observer {
    constructor(callback: ResizeObserverCallback) {
      super(callback)
      resized = () => callback([], this)
    }
  }
  const page = document.createElement("main")
  let height = 4000
  Object.defineProperty(page, "scrollHeight", { get: () => height })
  const root = createRoot(page)
  try {
    flushSync(() => root.render(createElement(LandingBackground)))
    const layer = page.firstElementChild!
    const move = () =>
      window.dispatchEvent(new MouseEvent("mousemove", { clientX: 400, clientY: 3900 }))
    while (!layer.querySelector("[style*=scale]")) {
      await Bun.sleep(1)
      move()
      frame?.(0)
    }
    const icons = layer.childElementCount
    // WHY: React leaves room for a frame between its removal of the icons and a plain effect only when the removal is slow, so the first one sleeps past React's 5 ms.
    const shorter = Promise.withResolvers<void>()
    const removeChild = layer.removeChild.bind(layer)
    layer.removeChild = (icon) => {
      layer.removeChild = removeChild
      Bun.sleepSync(20)
      queueMicrotask(() => {
        try {
          frame?.(0)
          shorter.resolve()
        } catch (error) {
          shorter.reject(error)
        }
      })
      return removeChild(icon)
    }
    move()
    expect(frame).toBeDefined()
    height = 800
    resized()
    await shorter.promise
    expect(layer.childElementCount).toBeLessThan(icons)
  } finally {
    flushSync(() => root.unmount())
    globalThis.ResizeObserver = observer
    ask.mockRestore()
    cancel.mockRestore()
  }
})
