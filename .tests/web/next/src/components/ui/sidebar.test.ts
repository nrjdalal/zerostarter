import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../dom"
import { fromRoot, web } from "../../../../../root"

const { createElement, flushSync } = await openDom()
const { Suspense, use } = await import(web.resolve("react"))
const { hydrateRoot } = await import(web.resolve("react-dom/client"))
const { renderToString } = await import(web.resolve("react-dom/server"))
const { SidebarProvider, useSidebar } =
  await import("../../../../../../web/next/src/components/ui/sidebar")

const sidebar = await Bun.file(fromRoot("web/next/src/components/ui/sidebar.tsx")).text()

test("the page behind the open mobile sheet is inert, so a screen reader stays in the sheet", () => {
  const wrapper = sidebar.slice(sidebar.indexOf('data-slot="sidebar-wrapper"'))
  expect(wrapper.slice(0, wrapper.indexOf("{...props}"))).toContain(
    "inert={isMobile && openMobile}",
  )
})

test("a collapsed group label lets the pointer through to the icon it sits over", () => {
  const label = sidebar.slice(sidebar.indexOf("const SidebarGroupLabel"))
  const classes = label.match(/"flex h-8 shrink-0[^"]*"/)?.[0] ?? ""
  expect(classes).toContain("group-data-[collapsible=icon]:opacity-0")
  expect(classes).toContain("group-data-[collapsible=icon]:pointer-events-none")
})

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
