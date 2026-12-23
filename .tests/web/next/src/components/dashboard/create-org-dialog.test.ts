import { afterAll, expect, mock, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

const source = await Bun.file(
  fromRoot("web/next/src/components/dashboard/create-org-dialog.tsx"),
).text()

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const ok = () => Promise.resolve(Response.json({ id: "org-1" }))
const refused = () => Promise.resolve(Response.json({ message: "no" }, { status: 500 }))
const dropped = () => Promise.reject(new TypeError("Failed to fetch"))

let create = ok
let setActive = ok

// WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the dialog's import.
const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    (url: string | URL | Request) =>
      String(url).endsWith("/organization/set-active") ? setActive() : create(),
    { preconnect: globalThis.fetch.preconnect },
  ),
)

const { createElement, useState } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
const { toast } = await import("../../../../../../web/next/src/components/ui/toast")
const { CreateOrgDialog } =
  await import("../../../../../../web/next/src/components/dashboard/create-org-dialog")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  fetch.mockRestore()
  await GlobalRegistrator.unregister()
})

test("the dialog awaits onCreated inside its try, so the switcher keeps loading until the refetch settles", () => {
  expect(source).toContain("onCreated: (organizationId: string) => Promise<unknown>")
  const submit = source.slice(
    source.indexOf("setOrgTransitioning(true)"),
    source.indexOf("setOrgTransitioning(false)"),
  )
  expect(submit).toContain("await onCreated(result.data.id)\n        }\n      } finally {")
})

const failed = {
  title:
    "Organization created, but switching to it failed. Reload the page, then select it in the sidebar.",
  type: "error",
}
const switched = { title: "Organization created!", type: "success" }
const notCreated = { title: "Failed to create organization", type: "error" }

test.each([
  { name: "a switch that passes", created: 1, shown: switched },
  { name: "a switch that is refused", activeAnswer: refused, shown: failed },
  { name: "a switch that is dropped", activeAnswer: dropped, shown: failed },
  {
    name: "a create that is refused",
    createAnswer: refused,
    open: true,
    shown: { title: "no", type: "error" },
  },
  { name: "a create that is dropped", createAnswer: dropped, open: true, shown: notCreated },
])(
  "$name says so, frees the form, and closes the dialog only once the organization exists, so a second press cannot create a twin",
  async ({ activeAnswer = ok, createAnswer = ok, created = 0, open = false, shown }) => {
    create = createAnswer
    setActive = activeAnswer
    const add = spyOn(toast, "add")
    const onCreated = mock(async () => {})
    const setOpen = mock<(open: boolean) => void>(() => {})
    const settled = Promise.withResolvers<void>()
    // WHY: the switcher re-renders the dialog only as its own loading state turns, so this parent holds that state as the switcher does.
    const Switcher = () => {
      const [orgTransitioning, setTransitioning] = useState(false)
      const setOrgTransitioning = (transitioning: boolean) => {
        flushSync(() => setTransitioning(transitioning))
        if (!transitioning) settled.resolve()
      }
      const props = { onCreated, open: true, orgTransitioning, setOpen, setOrgTransitioning }
      return createElement(CreateOrgDialog, props)
    }
    const root = createRoot(document.createElement("div"))
    flushSync(() => root.render(createElement(Switcher)))
    const input = document.querySelector<HTMLInputElement>("#create-org input")!
    const button = document.querySelector("#create-org [type=submit]")!
    // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Acme")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    document
      .querySelector("#create-org")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settled.promise
    await new Promise((resolve) => setTimeout(resolve))
    const toasts = add.mock.calls.map(([options]) => options)
    const stuck = input.disabled || button.getAttribute("aria-disabled") === "true"
    const { value } = input
    flushSync(() => root.unmount())
    add.mockRestore()
    expect(stuck).toBe(false)
    expect(value).toBe(open ? "Acme" : "")
    expect(onCreated).toHaveBeenCalledTimes(created)
    expect(setOpen.mock.calls).toEqual(open ? [] : [[false]])
    expect(toasts).toEqual([shown])
  },
)
