import { expect, test } from "bun:test"

import { openDom, submit, waitFor } from "../../../../../dom"
import { fromRoot, web } from "../../../../../root"

const { createElement, createRoot, flushSync, typeInto } = await openDom(async () =>
  Response.json({ data: { count: 25 } }),
)

// WHY: require.resolve picks the CommonJS build, whose context the page does not read.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { features } = await import(web.resolve("@packages/config/site"))
// WHY: the page is not found while the waitlist is off, which is how a new project starts.
features.waitlist = true
const { default: WaitlistPage } = await import("../../../../../../web/next/src/app/waitlist/page")

test.each([
  { name: "254 characters passes", shown: undefined, value: `${"a".repeat(242)}@example.com` },
  {
    name: "255 characters names the limit",
    shown: "Use 254 characters or fewer.",
    value: `${"a".repeat(243)}@example.com`,
  },
  { name: "the wrong shape says so", shown: "Enter a full email address.", value: "ada" },
])("a waitlist email of $name", async ({ value, shown }) => {
  const container = document.createElement("div")
  const root = createRoot(container)
  const client = new QueryClient()
  flushSync(() =>
    root.render(createElement(QueryClientProvider, { client }, createElement(WaitlistPage))),
  )
  typeInto(container.querySelector("[name=email]")!, value)
  submit(container.querySelector("form"))
  await new Promise((resolve) => setTimeout(resolve))
  const error = container.querySelector("[role=alert]")?.textContent
  flushSync(() => root.unmount())
  expect(error).toBe(shown)
})

test("the waitlist count fades in once, so neither Back nor a click on the logo plays it again", async () => {
  const container = document.createElement("div")
  const client = new QueryClient()
  const open = () => {
    const root = createRoot(container)
    flushSync(() =>
      root.render(createElement(QueryClientProvider, { client }, createElement(WaitlistPage))),
    )
    return root
  }
  const fading = () => container.querySelector(".fade-in")
  const first = open()
  await waitFor(fading)
  flushSync(() => fading()!.dispatchEvent(new Event("animationend", { bubbles: true })))
  expect(fading()).toBeNull()
  expect(container.textContent).toContain("25")
  flushSync(() => first.unmount())
  const second = open()
  expect(container.textContent).toContain("25")
  expect(fading()).toBeNull()
  flushSync(() => second.unmount())
})

test("the joined sentence lands in a status region that was on the page before it", async () => {
  const container = document.createElement("div")
  const root = createRoot(container)
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(WaitlistPage),
      ),
    ),
  )
  const status = container.querySelector("[role=status]")
  expect(status?.textContent).toBe("")
  typeInto(container.querySelector("[name=email]")!, "ada@example.com")
  submit(container.querySelector("form"))
  await waitFor(() => container.textContent?.includes("on the list"))
  expect(status?.textContent).toContain("You're on the list.")
  expect(container.querySelector("form")).toBeNull()
  flushSync(() => root.unmount())
})
