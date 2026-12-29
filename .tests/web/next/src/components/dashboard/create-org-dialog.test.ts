import { expect, mock, spyOn, test } from "bun:test"

import { openDom, submit, waitFor } from "../../../../../dom"

const ok = () => Promise.resolve(Response.json({ id: "org-1" }))
const refused = () => Promise.resolve(Response.json({ message: "no" }, { status: 500 }))
const dropped = () => Promise.reject(new TypeError("Failed to fetch"))

let create = ok
let setActive = ok

const { createElement, createRoot, flushSync, typeInto } = await openDom((url) =>
  url.endsWith("/organization/set-active") ? setActive() : create(),
)

const { toast } = await import("../../../../../../web/next/src/components/ui/toast")
const { CreateOrgDialog } =
  await import("../../../../../../web/next/src/components/dashboard/create-org-dialog")

const send = (name: string, props: object = {}) => {
  const root = createRoot(document.createElement("div"))
  const nothing = () => {}
  const all = { onCreated: nothing, open: true, setOpen: nothing, setOrgTransitioning: nothing }
  flushSync(() => root.render(createElement(CreateOrgDialog, { ...all, ...props })))
  typeInto(document.querySelector("#create-org input")!, name)
  submit(document.querySelector("#create-org"))
  return () => flushSync(() => root.unmount())
}

test("the switcher gets the new one, and stays in transition until onCreated settles", async () => {
  create = ok
  setActive = ok
  const refetch = Promise.withResolvers<void>()
  const loading: boolean[] = []
  const onCreated = mock((_organization: { id: string }) => refetch.promise)
  const end = send("Acme", {
    onCreated,
    setOrgTransitioning: (transitioning: boolean) => loading.push(transitioning),
  })
  await waitFor(() => onCreated.mock.calls.length)
  const during = [...loading]
  refetch.resolve()
  await waitFor(() => !loading.at(-1))
  end()
  expect(onCreated.mock.calls).toMatchObject([[{ id: "org-1" }]])
  expect({ during, loading }).toEqual({ during: [true], loading: [true, false] })
})

test("a name of spaces alone is too short", async () => {
  const end = send("    ")
  await new Promise((resolve) => setTimeout(resolve, 20))
  const words = document.querySelector("#create-org [role=alert]")?.textContent
  end()
  expect(words).toBe("Use at least 2 characters.")
})

const failed = {
  title: "Your organization is ready. Reload to open it.",
  type: "error",
}
const switched = { title: "Organization created!", type: "success" }
const notCreated = { title: "Organization not created. Try again.", type: "error" }

test.each([
  { name: "a switch that passes", created: 1, shown: switched },
  { name: "a switch that is refused", activeAnswer: refused, shown: failed },
  { name: "a switch that is dropped", activeAnswer: dropped, shown: failed },
  {
    name: "a create that is refused",
    createAnswer: refused,
    open: true,
    shown: notCreated,
  },
  { name: "a create that is dropped", createAnswer: dropped, open: true, shown: notCreated },
])(
  "$name says so, frees the form, and closes the dialog only once the organization exists, so a second press cannot create a twin",
  async ({ activeAnswer = ok, createAnswer = ok, created = 0, open = false, shown }) => {
    create = createAnswer
    setActive = activeAnswer
    const add = spyOn(toast, "add")
    const log = spyOn(console, "error").mockImplementation(() => {})
    const onCreated = mock(async () => {})
    const setOpen = mock<(open: boolean) => void>(() => {})
    const settled = Promise.withResolvers<void>()
    const setOrgTransitioning = (transitioning: boolean) => {
      if (!transitioning) settled.resolve()
    }
    const end = send("Acme", { onCreated, setOpen, setOrgTransitioning })
    const input = document.querySelector<HTMLInputElement>("#create-org input")!
    const button = document.querySelector("#create-org [type=submit]")!
    await settled.promise
    await new Promise((resolve) => setTimeout(resolve))
    const toasts = add.mock.calls.map(([options]) => options)
    const stuck = input.readOnly || button.getAttribute("aria-disabled") === "true"
    const { value } = input
    end()
    add.mockRestore()
    const reasons = log.mock.calls.length
    log.mockRestore()
    expect(stuck).toBe(false)
    expect(value).toBe(open ? "Acme" : "")
    expect(onCreated).toHaveBeenCalledTimes(created)
    expect(setOpen.mock.calls).toEqual(open ? [] : [[false]])
    expect(toasts).toEqual([shown])
    expect(reasons).toBe(shown === switched ? 0 : 1)
  },
)
