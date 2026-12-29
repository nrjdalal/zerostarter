import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../dom"
import { fromRoot } from "../../../../../root"

process.env.NEXT_PUBLIC_USERJOT_URL = "https://feedback.example.com"

const { createElement, createRoot, flushSync } = await openDom(async () => Response.json(null))
const { SidebarProvider } = await import("../../../../../../web/next/src/components/ui/sidebar")
const { SidebarUserMenu } =
  await import("../../../../../../web/next/src/components/shell/sidebar-user-menu")

const source = await Bun.file(
  fromRoot("web/next/src/components/shell/sidebar-user-menu.tsx"),
).text()

test("log out leaves with a full page load, so Back shows no signed-in page, only once the server says so, and else says that the person is still signed in", () => {
  expect(source).toMatch(
    /if \(data\) \{\s+forgetOrgName\(\)\s+return window\.location\.assign\("\/"\)/,
  )
  expect(source).toContain("errorText(error, STILL_SIGNED_IN)")
})

test.each([
  [undefined, ["Home", "Settings", "Feedback", "Log out"]],
  ["dashboard", ["Home", "Console", "Settings", "Feedback", "Log out"]],
  ["console", ["Home", "Dashboard", "Feedback", "Log out"]],
] as const)("the menu of area %s holds %j", async (area, labels) => {
  const user = { id: "ada", name: "Ada", email: "ada@example.com" }
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  flushSync(() =>
    root.render(
      createElement(SidebarProvider, null, createElement(SidebarUserMenu, { area, user })),
    ),
  )
  document.querySelector<HTMLElement>("[data-sidebar=menu-button]")!.click()
  await waitFor(() => document.querySelector("[role=menuitem]"))
  const items = [...document.querySelectorAll("[role=menuitem]")].map((node) => node.textContent)
  expect(items).toEqual([...labels])
  flushSync(() => root.unmount())
  document.body.replaceChildren()
})
