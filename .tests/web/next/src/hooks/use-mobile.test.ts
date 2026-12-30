import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../dom"
import { web } from "../../../../root"

const { createElement, flushSync } = await openDom()
const { Suspense, use } = await import(web.resolve("react"))
const { hydrateRoot } = await import(web.resolve("react-dom/client"))
const { renderToString } = await import(web.resolve("react-dom/server"))
const { SidebarProvider, useSidebar } =
  await import("../../../../../web/next/src/components/ui/sidebar")

test.each([
  ["a phone", 400],
  ["a laptop", 1440],
])("%s builds the page beside the sidebar once", async (_, width) => {
  window.innerWidth = width
  let script: Promise<void> | undefined
  const Page = () => {
    if (script) use(script)
    return createElement("p", { ref: (el: Element | null) => void (el && builds.add(el)) }, "Users")
  }
  const Width = () => createElement("b", null, useSidebar().isMobile ? "phone" : "wide")
  const shell = createElement(
    SidebarProvider,
    null,
    createElement(Width),
    createElement("main", null, createElement(Suspense, null, createElement(Page))),
  )

  const builds = new Set<Element>()
  const host = document.body.appendChild(document.createElement("div"))
  host.innerHTML = renderToString(shell)
  builds.add(host.querySelector("p")!)
  // WHY: on a slow phone the page's own script comes after the sidebar's, and only then can React drop the page.
  const { promise, resolve } = Promise.withResolvers<void>()
  script = promise
  const root = hydrateRoot(host, shell)
  await Bun.sleep(50)
  resolve()
  await waitFor(() => host.querySelector("b")!.textContent === (width < 768 ? "phone" : "wide"))
  await waitFor(() => host.querySelector("p"))

  expect(builds.size).toBe(1)
  flushSync(() => root.unmount())
  host.remove()
})
