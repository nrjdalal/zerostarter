import { afterAll, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { LandingBackground } =
  await import("../../../../../../web/next/src/components/marketing/landing-background")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

test("the first mouse move changes only the icons near the mouse", async () => {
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
    const icons = Array.from(layer.children) as HTMLElement[]
    const styles = () => icons.map((icon) => icon.style.cssText)
    const rest = styles()
    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 440, clientY: 320 }))
    const near = icons.filter(
      ({ dataset }) => Math.hypot(440 - Number(dataset.cx), 320 - Number(dataset.cy)) < 192,
    )
    const changed = styles()
    expect(near.length).toBeGreaterThan(0)
    expect(icons.filter((_, index) => changed[index] !== rest[index])).toEqual(near)
  } finally {
    flushSync(() => root.unmount())
    ask.mockRestore()
  }
})
