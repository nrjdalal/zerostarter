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

// WHY: the switcher re-renders the dialog only as its own loading state turns, so this parent holds that state as the switcher does.
const submit = async () => {
  const add = spyOn(toast, "add")
  const onCreated = mock(async () => {})
  const setOpen = mock<(open: boolean) => void>(() => {})
  const settled = Promise.withResolvers<void>()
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
  return { onCreated, setOpen, stuck, toasts, value }
}

const failed = {
  title:
    "Organization created, but switching to it failed. Reload the page, then select it in the sidebar.",
  type: "error",
}

test.each([
  {
    name: "passes",
    answer: ok,
    created: 1,
    shown: { title: "Organization created!", type: "success" },
  },
  {
    name: "is refused",
    answer: refused,
    created: 0,
    shown: failed,
  },
  {
    name: "is dropped",
    answer: dropped,
    created: 0,
    shown: failed,
  },
])(
  "a switch that $name says so, and closes the dialog so a second press cannot create a twin",
  async ({ answer, created, shown }) => {
    setActive = answer
    const { onCreated, setOpen, toasts, value } = await submit()
    expect(value).toBe("")
    expect(onCreated).toHaveBeenCalledTimes(created)
    expect(setOpen.mock.calls).toEqual([[false]])
    expect(toasts).toEqual([shown])
  },
)

test("a refused create says so, and leaves the dialog open with a form that works again", async () => {
  create = refused
  const { setOpen, stuck, toasts, value } = await submit()
  create = ok
  expect(toasts).toEqual([{ title: "no", type: "error" }])
  expect(setOpen).not.toHaveBeenCalled()
  expect(value).toBe("Acme")
  expect(stuck).toBe(false)
})

test("a create that loses its connection says so, and leaves the dialog open to try again", async () => {
  create = dropped
  const { setOpen, toasts, value } = await submit()
  create = ok
  expect(toasts).toEqual([{ title: "Failed to create organization", type: "error" }])
  expect(setOpen).not.toHaveBeenCalled()
  expect(value).toBe("Acme")
})
