import { afterAll, expect, mock, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

let held: Promise<void> | undefined
let status = 200
const names: string[] = []

// WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the form's import.
const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).endsWith("/update-user")) return Response.json(null)
      names.push(JSON.parse(String(init?.body)).name)
      await held
      if (!status) throw new TypeError("Failed to fetch")
      return Response.json({}, { status })
    },
    { preconnect: globalThis.fetch.preconnect },
  ),
)

const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
// WHY: the hook imports the ESM build, and the context lives per build, so the provider comes from the same one.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { toast } = await import("../../../../../../../../../../web/next/src/components/ui/toast")
const { NameForm } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/name-form")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  fetch.mockRestore()
  await GlobalRegistrator.unregister()
})

const mount = (refresh = () => {}) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      createElement(
        AppRouterContext.Provider,
        { value: { refresh } },
        createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          createElement(NameForm, { name: "Jane Doe" }),
        ),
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
    send: () =>
      host
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    type: (text: string) => {
      // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    },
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
      toasts: [{ title: "Failed to update your name. Please try again.", type: "error" }],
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
      toasts: [{ title: "Failed to update your name. Please try again.", type: "error" }],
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
  window.dispatchEvent(new Event(status ? "online" : "offline"))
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

test("an error waits for the first send", async () => {
  const { end, host, type } = mount()
  type("")
  await settle()
  const shown = host.querySelector('[role="alert"]')?.textContent
  end()
  expect(shown).toBeUndefined()
})

test("a refused send puts the focus on the input", async () => {
  const { end, input, send, type } = mount()
  type("")
  send()
  await settle()
  const focused = document.activeElement === input
  end()
  expect(focused).toBe(true)
})

test("an error is read out with its input, and goes once the text is right", async () => {
  const { end, host, input, send, type } = mount()
  type("")
  send()
  await settle()
  const id = host.querySelector('[role="alert"]')?.id
  const described = input.getAttribute("aria-describedby")
  type("Jane Roe")
  await settle()
  const left = host.querySelector('[role="alert"]')?.textContent
  end()
  expect(id).toBeTruthy()
  expect(described).toBe(id!)
  expect(left).toBeUndefined()
})

test("two sends at once save once", async () => {
  status = 200
  names.length = 0
  const { end, send, type } = mount()
  type("Jane Roe")
  send()
  send()
  await settle()
  end()
  expect(names).toEqual(["Jane Roe"])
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
