import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

const WEB = new URL("../../../../../../web/next/", import.meta.url).pathname
const fromWeb = (id: string) => import(Bun.resolveSync(id, WEB))

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost/", width: 1440, height: 900 })
  // WHY: happy-dom runs no animations; UI SDK's own test mount fills this gap the same way, so a closing popup ends at once.
  Element.prototype.getAnimations ??= () => []
})
afterAll(() => GlobalRegistrator.unregister())

const settle = () => new Promise((resolve) => setTimeout(resolve, 50))
// WHY: React's act is a development build export, and the suite runs under NODE_ENV=production, so each step waits for React's scheduler to flush instead.
const act = async (step: () => unknown) => {
  await step()
  await settle()
}
const unmounts: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const unmount of unmounts.splice(0)) await unmount()
})

async function mountSidebar(open: boolean) {
  const React = await fromWeb("react")
  const { createRoot } = await fromWeb("react-dom/client")
  const { SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider } =
    await import("../../../../../../web/next/src/components/ui/sidebar")
  const h = React.createElement
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  unmounts.push(() => act(async () => root.unmount()).then(() => host.remove()))
  await act(async () =>
    root.render(
      h(
        SidebarProvider,
        { defaultOpen: open },
        h(
          SidebarMenu,
          null,
          h(SidebarMenuItem, null, h(SidebarMenuButton, { tooltip: "Users" }, "Users")),
        ),
      ),
    ),
  )
  // WHY: read live, since a remount would leave a held element detached; the content renders outside the host, and each test unmounts its sidebar, so it is the page's one tooltip.
  const trigger = () => host.querySelector('[data-sidebar="menu-button"]') as HTMLElement
  const content = () => document.querySelector('[role="tooltip"]') as HTMLElement
  // WHY: these are the events a browser sends as a mouse moves onto or off an element, the enter and leave pair without bubbling. happy-dom lays nothing out, so the leave lands far from the trigger and its tooltip, which UI SDK's hover bridge reads to close.
  const pointer = (types: string[], clientX = 0, clientY = 0) =>
    act(async () => {
      for (const type of types)
        trigger().dispatchEvent(
          new PointerEvent(type, {
            bubbles: !/enter|leave/.test(type),
            clientX,
            clientY,
            pointerType: "mouse",
            relatedTarget: document.body,
          }),
        )
    })
  return {
    trigger,
    open: () => content().hasAttribute("data-open"),
    hidden: () => content().hasAttribute("hidden") && !content().hasAttribute("data-open"),
    hover: () => pointer(["pointerover", "pointerenter", "pointermove"]),
    leave: () => pointer(["pointerout", "pointerleave"], 900, 600),
    tab: () =>
      act(async () => {
        trigger().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Tab" }))
        trigger().focus()
      }),
    toggle: () =>
      act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "b", metaKey: true }))
      }),
  }
}

describe("a sidebar menu button's tooltip", () => {
  test("stays hidden after a hover while the sidebar is expanded", async () => {
    const sidebar = await mountSidebar(true)
    await sidebar.hover()
    await sidebar.leave()
    expect(sidebar.hidden()).toBe(true)
  })

  test("opens on hover while collapsed and hides again on leave", async () => {
    const sidebar = await mountSidebar(false)
    await sidebar.hover()
    expect(sidebar.open()).toBe(true)
    await sidebar.leave()
    expect(sidebar.hidden()).toBe(true)
  })

  test("hides when the sidebar expands under a tooltip a hover opened", async () => {
    const sidebar = await mountSidebar(false)
    await sidebar.hover()
    expect(sidebar.open()).toBe(true)
    await sidebar.toggle()
    await sidebar.leave()
    expect(sidebar.hidden()).toBe(true)
  })

  test("hides when the sidebar expands under a tooltip keyboard focus opened, and keeps the focus", async () => {
    const sidebar = await mountSidebar(false)
    await sidebar.tab()
    expect(sidebar.open()).toBe(true)
    await sidebar.toggle()
    expect(sidebar.hidden()).toBe(true)
    expect(document.activeElement).toBe(sidebar.trigger())
  })
})
