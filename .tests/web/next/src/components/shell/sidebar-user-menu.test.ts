import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../dom"
import { fromRoot } from "../../../../../root"

process.env.NEXT_PUBLIC_USERJOT_URL = "https://feedback.example.com"

const { createElement, createRoot, flushSync } = await openDom(async () => Response.json(null))
const { SidebarProvider } = await import("../../../../../../web/next/src/components/ui/sidebar")
const { SidebarUserMenu } =
  await import("../../../../../../web/next/src/components/shell/sidebar-user-menu")

const read = (path: string) => Bun.file(fromRoot(`web/next/src/${path}`)).text()
const hook = await read("hooks/use-log-out.ts")

test("log out leaves by the function that makes Back load the page again, only once the server says so, and else says that the person is still signed in", () => {
  expect(hook).toContain("if (data) return leaveSignedOut()")
  expect(hook).toContain("errorText(error, STILL_SIGNED_IN)")
})

test.each([
  ["Ada", ["Ada", "ada@example.com"], "AD"],
  ["", ["ada.l@example.com", ""], "AD"],
])("with the name %j the menu shows %j", (name, lines, initials) => {
  const user = { id: "ada", name, email: lines.find((line) => line.includes("@")) }
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  flushSync(() =>
    root.render(createElement(SidebarProvider, null, createElement(SidebarUserMenu, { user }))),
  )
  const trigger = document.querySelector("[data-sidebar=menu-button]")!
  expect([...trigger.querySelectorAll(".grid > span")].map((node) => node.textContent)).toEqual(
    lines,
  )
  expect(trigger.querySelector("[data-slot=avatar-fallback]")!.textContent).toBe(initials)
  flushSync(() => root.unmount())
  document.body.replaceChildren()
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
