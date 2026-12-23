import { afterAll, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(() => Promise.resolve(Response.json({ count: 0 })), {
    preconnect: globalThis.fetch.preconnect,
  }),
)

const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
// WHY: require.resolve picks the CommonJS build, whose context the page does not read.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { features } = await import(web.resolve("@packages/config/site"))
// WHY: the page is not found while the waitlist is off, which is how a new project starts.
features.waitlist = true
const { default: WaitlistPage } = await import("../../../../../../web/next/src/app/waitlist/page")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  fetch.mockRestore()
  await GlobalRegistrator.unregister()
})

test.each([
  { name: "254 characters passes", shown: undefined, value: `${"a".repeat(242)}@example.com` },
  {
    name: "255 characters names the limit",
    shown: "Please enter an email address of at most 254 characters.",
    value: `${"a".repeat(243)}@example.com`,
  },
  { name: "the wrong shape says so", shown: "Please enter a valid email address.", value: "ada" },
])("a waitlist email of $name", async ({ value, shown }) => {
  const container = document.createElement("div")
  const root = createRoot(container)
  const client = new QueryClient()
  flushSync(() =>
    root.render(createElement(QueryClientProvider, { client }, createElement(WaitlistPage))),
  )
  const input = container.querySelector<HTMLInputElement>("[name=email]")!
  // WHY: errors wait for the first send, so an empty form is sent before the value is typed.
  container
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  await new Promise((resolve) => setTimeout(resolve))
  // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
  flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })))
  const error = container.querySelector("[role=alert]")?.textContent
  flushSync(() => root.unmount())
  expect(error).toBe(shown)
})
