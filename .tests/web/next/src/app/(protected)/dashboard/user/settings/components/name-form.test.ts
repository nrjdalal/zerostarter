import { expect, mock, spyOn, test } from "bun:test"

import { openDom, submit } from "../../../../../../../../../dom"
import { web } from "../../../../../../../../../root"

let held: Promise<void> | undefined
let status = 200
const names: string[] = []

const { createElement, createRoot, flushSync, typeInto } = await openDom(async (url, init) => {
  if (!url.endsWith("/update-user")) return Response.json(null)
  names.push(JSON.parse(String(init?.body)).name)
  await held
  if (!status) throw new TypeError("Failed to fetch")
  return Response.json({}, { status })
})

const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { toast } = await import("../../../../../../../../../../web/next/src/components/ui/toast")
const { NameForm } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/name-form")

const mount = (refresh = () => {}, props: object = { name: "Jane Doe" }) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      createElement(
        AppRouterContext.Provider,
        { value: { refresh } },
        createElement(NameForm, props),
      ),
    ),
  )
  const input = host.querySelector("input")!
  return {
    end: () => {
      flushSync(() => root.unmount())
      host.remove()
    },
    host,
    input,
    send: () => submit(host.querySelector("form")),
    type: (text: string) => typeInto(input, text),
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

test.each([
  [
    "a save sends the trimmed name, says so, and refreshes the sidebar",
    "  Jane Roe ",
    200,
    {
      fieldError: undefined,
      refreshes: 1,
      sent: ["Jane Roe"],
      toasts: [{ title: "Name updated", type: "success" }],
    },
  ],
  [
    "a refused save says so and keeps the text",
    "Jane Roe",
    500,
    {
      fieldError: undefined,
      refreshes: 0,
      sent: ["Jane Roe"],
      toasts: [{ title: "Your name was not saved. Try again.", type: "error" }],
    },
  ],
  [
    "a save with no connection says so and keeps the text",
    "Jane Roe",
    0,
    {
      fieldError: undefined,
      refreshes: 0,
      sent: ["Jane Roe"],
      toasts: [{ title: "Your name was not saved. Try again.", type: "error" }],
    },
  ],
  [
    "an empty name is refused under the field and never sent",
    "",
    200,
    { fieldError: "Enter your name.", refreshes: 0, sent: [], toasts: [] },
  ],
  [
    "a name of spaces is refused under the field and never sent",
    "   ",
    200,
    { fieldError: "Enter your name.", refreshes: 0, sent: [], toasts: [] },
  ],
  [
    "a name of 65 characters is refused under the field and never sent",
    "a".repeat(65),
    200,
    { fieldError: "Use 64 characters or fewer.", refreshes: 0, sent: [], toasts: [] },
  ],
])("%s", async (_, typed, answer, expected) => {
  status = answer
  names.length = 0
  const add = spyOn(toast, "add")
  const refresh = mock(() => {})
  const { end, host, input, send, type } = mount(refresh)
  type(typed)
  send()
  await settle()
  const result = {
    fieldError: host.querySelector('[role="alert"]')?.textContent,
    refreshes: refresh.mock.calls.length,
    sent: [...names],
    text: input.value,
    toasts: add.mock.calls.map(([options]) => options),
  }
  end()
  add.mockRestore()
  expect(result).toEqual({ ...expected, text: typed })
})

test("a first name is saved with no word of an update, since the page itself follows", async () => {
  status = 200
  names.length = 0
  const add = spyOn(toast, "add")
  const refresh = mock(() => {})
  const { end, host, send, type } = mount(refresh, {
    name: "",
    label: "Your name",
    submit: "Continue",
  })
  const words = [
    host.querySelector("label")!.textContent,
    host.querySelector("button")!.textContent,
  ]
  type(" Jane Roe")
  send()
  await settle()
  const toasts = add.mock.calls.length
  end()
  add.mockRestore()
  expect({ names, refreshes: refresh.mock.calls.length, toasts, words }).toEqual({
    names: ["Jane Roe"],
    refreshes: 1,
    toasts: 0,
    words: ["Your name", "Continue"],
  })
})

test("PostHog records nothing of the field", () => {
  const { end, input } = mount()
  const isLeftOut = input.classList.contains("ph-no-capture")
  end()
  expect(isLeftOut).toBe(true)
})

test("an error waits for the first send", async () => {
  const { end, host, type } = mount()
  type("")
  await settle()
  const shown = host.querySelector('[role="alert"]')?.textContent
  end()
  expect(shown).toBeUndefined()
})

test("the input turns read-only while it saves, since a disabled one drops the focus", async () => {
  status = 200
  const answer = Promise.withResolvers<void>()
  held = answer.promise
  const { end, input, send, type } = mount()
  type("Jane Roe")
  send()
  await settle()
  const saving = { disabled: input.disabled, readOnly: input.readOnly }
  answer.resolve()
  held = undefined
  await settle()
  const saved = { disabled: input.disabled, readOnly: input.readOnly }
  end()
  expect({ saved, saving }).toEqual({
    saved: { disabled: false, readOnly: false },
    saving: { disabled: false, readOnly: true },
  })
})
