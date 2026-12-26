import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { WarmLink } = await import("../../../../../../web/next/src/components/common/warm-link")

afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const mount = () => {
  const asked: unknown[] = []
  const router = { prefetch: (...args: unknown[]) => asked.push(args) }
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      createElement(
        AppRouterContext.Provider,
        { value: router },
        createElement(WarmLink, { href: "/docs/manage/forms" }, "Forms"),
      ),
    ),
  )
  const link = Object.assign(host.querySelector("a")!, {
    matches: (selector: string) => selector === ":focus-visible",
  })
  const over = (pointerType: string) =>
    link.dispatchEvent(new window.PointerEvent("pointerover", { bubbles: true, pointerType }))
  return { asked, link, over, root }
}

test("a warm link asks for its whole page on a mouse hover and on focus, not on a touch", () => {
  const { asked, link, over, root } = mount()
  over("touch")
  expect(asked).toEqual([])
  over("mouse")
  link.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }))
  expect(asked).toEqual([
    ["/docs/manage/forms", { kind: "full" }],
    ["/docs/manage/forms", { kind: "full" }],
  ])
  root.unmount()
})

test("a reader who saves data is left alone", () => {
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } })
  const { asked, over, root } = mount()
  over("mouse")
  expect(asked).toEqual([])
  root.unmount()
})
