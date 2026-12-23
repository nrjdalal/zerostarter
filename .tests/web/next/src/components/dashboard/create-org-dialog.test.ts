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

let setActive: () => Promise<Response>

// WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the dialog's import.
const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    (url: string | URL | Request) =>
      String(url).endsWith("/organization/set-active")
        ? setActive()
        : Promise.resolve(Response.json({ id: "org-1" })),
    { preconnect: globalThis.fetch.preconnect },
  ),
)

const { createElement } = await import(web.resolve("react"))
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

test.each([
  {
    name: "passes",
    answer: () => Promise.resolve(Response.json({ id: "org-1" })),
    created: 1,
    shown: { title: "Organization created!", type: "success" },
  },
  {
    name: "is refused",
    answer: () => Promise.resolve(Response.json({ message: "no" }, { status: 500 })),
    created: 0,
    shown: failed,
  },
  {
    name: "is dropped",
    answer: () => Promise.reject(new TypeError("Failed to fetch")),
    created: 0,
    shown: failed,
  },
])(
  "a switch that $name says so, and closes the dialog so a second press cannot create a twin",
  async ({ answer, created, shown }) => {
    setActive = answer
    const add = spyOn(toast, "add")
    const onCreated = mock(async () => {})
    const setOpen = mock<(open: boolean) => void>(() => {})
    const root = createRoot(document.createElement("div"))
    const settled = new Promise<void>((resolve) => {
      const setOrgTransitioning = (transitioning: boolean) => {
        if (!transitioning) resolve()
      }
      const props = { onCreated, open: true, setOpen, setOrgTransitioning }
      flushSync(() => root.render(createElement(CreateOrgDialog, props)))
    })
    const input = document.querySelector<HTMLInputElement>("#create-org input")!
    // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Acme")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    document
      .querySelector("#create-org")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settled
    const toasts = add.mock.calls.map(([options]) => options)
    const { value } = input
    flushSync(() => root.unmount())
    add.mockRestore()
    expect(value).toBe("")
    expect(onCreated).toHaveBeenCalledTimes(created)
    expect(setOpen.mock.calls).toEqual([[false]])
    expect(toasts).toEqual([shown])
  },
)
