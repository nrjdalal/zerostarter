import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../dom"
import { fromRoot, web } from "../../../../../root"

let session: { user: { name: string } } | null
const { createElement, createRoot, flushSync } = await openDom(async () => Response.json(session))
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { SearchParamsContext } = await import(
  web.resolve("next/dist/shared/lib/hooks-client-context.shared-runtime")
)
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { Navbar } = await import("../../../../../../web/next/src/components/common/navbar")

test.each([
  ["Dashboard", { user: { name: "Ada" } }],
  ["Login", null],
] as const)(
  "the top bar's %s label fades in once, so neither Back nor a click on the logo plays it again",
  async (text, answer) => {
    session = answer
    const client = new QueryClient()
    const open = () => {
      const root = createRoot(document.body.appendChild(document.createElement("div")))
      const bar = createElement(QueryClientProvider, { client }, createElement(Navbar))
      const page = createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams() },
        bar,
      )
      flushSync(() => root.render(createElement(AppRouterContext.Provider, { value: {} }, page)))
      return root
    }
    const label = () =>
      [...document.querySelectorAll("header span")].find((node) => node.textContent === text)
    const first = open()
    await waitFor(label)
    expect(label()!.className).toContain("fade-in")
    flushSync(() => label()!.dispatchEvent(new Event("animationend", { bubbles: true })))
    expect(label()!.className).not.toContain("fade-in")
    flushSync(() => first.unmount())
    const second = open()
    expect(label()!.className).not.toContain("fade-in")
    flushSync(() => second.unmount())
  },
)
