import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../dom"
import { fromRoot, web } from "../../../../../root"

const { createElement, createRoot, flushSync } = await openDom(async () =>
  Response.json({ user: { name: "Ada" } }),
)
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { Navbar } = await import("../../../../../../web/next/src/components/common/navbar")

test("the label of the top bar fades in once, so Back does not play it again", async () => {
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  const client = new QueryClient()
  const page = createElement(QueryClientProvider, { client }, createElement(Navbar))
  flushSync(() => root.render(createElement(AppRouterContext.Provider, { value: {} }, page)))
  const label = () => document.querySelector("a[href='/dashboard'] span")
  await waitFor(label)
  expect(label()!.className).toContain("fade-in")
  flushSync(() => label()!.dispatchEvent(new Event("animationend", { bubbles: true })))
  expect(label()!.className).toBe("")
  flushSync(() => root.unmount())
})
