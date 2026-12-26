import { afterAll, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { scan as glob } from "../../../../../glob"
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
const { PathnameContext } = await import(
  web.resolve("next/dist/shared/lib/hooks-client-context.shared-runtime")
)
const { SidebarNav } = await import("../../../../../../web/next/src/components/shell/sidebar-nav")
const { SidebarProvider } = await import("../../../../../../web/next/src/components/ui/sidebar")
const groups = [{ items: [{ title: "Forms", url: "/docs/manage/forms" }], label: "Manage" }]

afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const mount = (warm?: boolean, focusVisible = true) => {
  const asked: unknown[] = []
  const router = { prefetch: (...args: unknown[]) => asked.push(args) }
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      createElement(
        AppRouterContext.Provider,
        { value: router },
        createElement(
          PathnameContext.Provider,
          { value: "/docs" },
          createElement(SidebarProvider, null, createElement(SidebarNav, { groups, warm })),
        ),
      ),
    ),
  )
  const link = Object.assign(host.querySelector("a")!, {
    matches: (selector: string) => selector === ":focus-visible" && focusVisible,
  })
  const over = (pointerType: string) =>
    link.dispatchEvent(new window.PointerEvent("pointerover", { bubbles: true, pointerType }))
  return { asked, link, over, root }
}

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

const scan = async (needle: string) => {
  const hits: string[] = []
  for await (const path of glob("**/*.{ts,tsx}", fromRoot("web/next/src")))
    if (!path.startsWith("components/ui/") && (await read(path)).includes(needle)) hits.push(path)
  return hits.sort()
}

describe("SidebarNav", () => {
  test("is the one place a sidebar link closes the mobile sidebar", async () => {
    expect(await scan("setOpenMobile(false)")).toEqual(["components/shell/sidebar-nav.tsx"])
  })

  test("the console and the docs render their list of pages", async () => {
    const sidebar = await read("components/console/sidebar.tsx")
    expect(sidebar.match(/<SidebarNav /g)?.length).toBe(2)
    expect(await read("app/(content)/docs/layout.tsx")).toContain("<SidebarNav ")
  })

  test("the public docs alone load a page as the mouse reaches its link", async () => {
    expect(await read("app/(content)/docs/layout.tsx")).toMatch(/<SidebarNav [^>]*\bwarm \/>/)
    expect(await read("components/console/sidebar.tsx")).not.toMatch(/\bwarm\b/)
  })

  test("opens a group that turns active during render, with no effect", async () => {
    const nav = await read("components/shell/sidebar-nav.tsx")
    expect(nav).toContain("if (active !== wasActive) {")
    expect(nav).not.toContain("useEffect")
  })
})

describe("sidebar footers", () => {
  test("the console's footer holds the user menu, which logs out", async () => {
    expect(await read("app/(console)/console/layout.tsx")).toContain("<ConsoleFooter ")
    expect(await read("components/console/sidebar.tsx")).toContain("<SidebarUserMenu ")
  })

  test("the docs' footer links to Feedback, in a new tab", async () => {
    const docs = await read("components/docs/sidebar.tsx")
    expect(docs).toContain('<a href={env.NEXT_PUBLIC_USERJOT_URL} target="_blank"')
  })

  test("the version label shows the app's version", async () => {
    expect(await read("components/shell/version-label.tsx")).toContain("v{config.app.version}")
  })
})

test("a warm link asks for its whole page on a mouse hover and on focus, not on a touch", () => {
  const { asked, link, over, root } = mount(true)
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

test("a tap's focus asks for nothing, and neither does a sidebar without warm", () => {
  for (const [warm, focusVisible] of [
    [true, false],
    [false, true],
  ] as const) {
    const { asked, link, over, root } = mount(warm, focusVisible)
    link.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }))
    if (!warm) over("mouse")
    expect(asked).toEqual([])
    root.unmount()
  }
})

test("a reader who saves data is left alone", () => {
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } })
  const { asked, over, root } = mount(true)
  over("mouse")
  expect(asked).toEqual([])
  root.unmount()
})
