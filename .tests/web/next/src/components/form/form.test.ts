import { afterAll, afterEach, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement: h } = await import(web.resolve("react"))
const { createRoot, hydrateRoot } = await import(web.resolve("react-dom/client"))
const { renderToString } = await import(web.resolve("react-dom/server"))
const { flushSync } = await import(web.resolve("react-dom"))
const { useForm } = await import(Bun.resolveSync("@tanstack/react-form", fromRoot("web/next")))
const { CheckboxField } =
  await import("../../../../../../web/next/src/components/form/checkbox-field")
const { Form, SubmitButton } = await import("../../../../../../web/next/src/components/form/form")
const { InputGroupField } =
  await import("../../../../../../web/next/src/components/form/input-group-field")
const { NumberField } = await import("../../../../../../web/next/src/components/form/number-field")
const { RadioGroupField } =
  await import("../../../../../../web/next/src/components/form/radio-group-field")
const { SelectField } = await import("../../../../../../web/next/src/components/form/select-field")
const { SwitchField } = await import("../../../../../../web/next/src/components/form/switch-field")
const { TextField } = await import("../../../../../../web/next/src/components/form/text-field")
const { TextareaField } =
  await import("../../../../../../web/next/src/components/form/textarea-field")
const { toast } = await import("../../../../../../web/next/src/components/ui/toast")
const { UserError } = await import("../../../../../../web/next/src/lib/error-text")
const { z } = await import("../../../../../../web/next/src/lib/zod")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const formSchema = z.object({
  name: z.string().check(z.minLength(1, { error: "Enter a name." })),
  agree: z.boolean().check(z.refine((on) => on, { error: "Agree to go on." })),
  alerts: z.boolean(),
  bio: z.string().check(z.minLength(1, { error: "Enter a bio." })),
  plan: z.string().check(z.minLength(1, { error: "Pick a plan." })),
  role: z.string().check(z.minLength(1, { error: "Pick a role." })),
  seats: z.number({ error: "Enter a number of seats." }),
  site: z.string().check(z.minLength(1, { error: "Enter a site." })),
})

const options = [
  { label: "First", value: "first" },
  { label: "Second", value: "second" },
]

const FIELDS: [name: string, Field: unknown, words: object][] = [
  ["name", TextField, { description: "Shown to your team.", label: "Name" }],
  ["seats", NumberField, { label: "Seats" }],
  ["bio", TextareaField, { label: "Bio" }],
  ["site", InputGroupField, { label: "Site" }],
  ["role", SelectField, { label: "Role", options }],
  ["plan", RadioGroupField, { label: "Plan", options }],
  ["agree", CheckboxField, { label: "I agree" }],
  ["alerts", SwitchField, { label: "Alerts" }],
]

const GOOD = {
  name: "Jane Roe",
  agree: true,
  alerts: false,
  bio: "Writes code.",
  plan: "first",
  role: "second",
  seats: 3 as number | undefined,
  site: "example.com",
}
const EMPTY = {
  ...GOOD,
  name: "",
  agree: false,
  bio: "",
  plan: "",
  role: "",
  seats: undefined,
  site: "",
}

const ends: (() => void)[] = []
afterEach(() => {
  for (const end of ends.splice(0)) end()
})

const mount = ({
  hide,
  onSubmit = () => {},
  schema = formSchema,
  values = GOOD,
  words = {},
}: {
  hide?: string
  onSubmit?: (value: typeof GOOD) => unknown
  schema?: typeof formSchema
  values?: typeof GOOD
  words?: object
} = {}) => {
  const Trial = () => {
    const form = useForm({
      defaultValues: values,
      onSubmit: ({ value }: { value: typeof GOOD }) => onSubmit(value),
      validators: { onSubmit: schema },
    })
    return h(
      Form,
      { form },
      ...FIELDS.filter(([name]) => name !== hide).map(([name, Field, own]) =>
        h(form.Field, {
          name,
          children: (field: unknown) => h(Field, { field, ...own, ...words }),
          key: name,
        }),
      ),
      h(SubmitButton, { form }, "Save"),
    )
  }
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() => root.render(h(Trial)))
  ends.push(() => {
    flushSync(() => root.unmount())
    host.remove()
  })
  const find = (selector: string) => host.querySelector<HTMLInputElement>(selector)!
  return {
    alerts: () => [...host.querySelectorAll('[role="alert"]')].map((el) => el.textContent),
    find,
    send: () =>
      find("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    type: (selector: string, text: string) => {
      const input = find(selector)
      const { prototype } =
        input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
      // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
      Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, text)
      flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })))
    },
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

test("an empty send names every fault, and the focus goes to the first, then to the next one left", async () => {
  const { alerts, find, send, type } = mount({ values: EMPTY })
  expect(alerts()).toEqual([])
  send()
  await settle()
  expect(alerts()).toEqual([
    "Enter a name.",
    "Enter a number of seats.",
    "Enter a bio.",
    "Enter a site.",
    "Pick a role.",
    "Pick a plan.",
    "Agree to go on.",
  ])
  expect(document.activeElement).toBe(find("[name=name]"))
  type("[name=name]", "Jane Roe")
  type("[name=seats]", "3")
  send()
  await settle()
  expect(document.activeElement).toBe(find("[name=bio]"))
})

test("an error stays when the focus leaves a field that is still wrong", async () => {
  const { alerts, find, send } = mount({ values: EMPTY })
  send()
  await settle()
  const shown = alerts()
  expect(shown.length).toBe(7)
  for (const wrong of find("form").querySelectorAll<HTMLElement>("[aria-invalid=true]"))
    wrong.focus()
  find("[type=submit]").focus()
  await settle()
  expect(alerts()).toEqual(shown)
})

test.each([
  ["agree", "checkbox"],
  ["plan", "radio"],
  ["role", "combobox"],
] as const)("a refused %s takes the focus", async (name, role) => {
  const { send } = mount({ values: { ...GOOD, [name]: EMPTY[name] } })
  send()
  await settle()
  expect(document.activeElement?.getAttribute("role")).toBe(role)
})

test.each([
  ["disabled", ":disabled, [aria-disabled=true]"],
  ["readOnly", "[readonly], [aria-readonly=true]"],
  ["required", "[required], [aria-required=true]"],
])("%s reaches all eight kinds of field", (word, selector) => {
  const reached = (words: object) => {
    const { find } = mount({ words })
    return [...find("form").querySelectorAll(":scope > [data-slot=field]")].map(
      (row) => !!row.querySelector(selector),
    )
  }
  expect([reached({}), reached({ [word]: true })]).toEqual([
    FIELDS.map(() => false),
    FIELDS.map(() => true),
  ])
})

test("a disabled field greys its labels, each choice's too", () => {
  const { find } = mount({ words: { disabled: true } })
  const labels = [...find("form").querySelectorAll("label")]
  expect(labels.map((label) => !!label.closest("[data-disabled=true]"))).toEqual(
    labels.map(() => true),
  )
})

test("a hidden label stays for a screen reader", () => {
  const { find } = mount({ words: { hideLabel: true } })
  expect(find("form").querySelectorAll("label.sr-only").length).toBe(8)
})

test("a hint, then the error in its place, is read out with its input", async () => {
  const { find, send, type } = mount()
  const note = () => document.getElementById(find("[name=name]").getAttribute("aria-describedby")!)
  expect(note()?.textContent).toBe("Shown to your team.")
  type("[name=name]", "")
  send()
  await settle()
  expect(note()?.textContent).toBe("Enter a name.")
  expect(note()?.getAttribute("role")).toBe("alert")
  expect(find("[name=name]").getAttribute("aria-invalid")).toBe("true")
  type("[name=name]", "Jane Roe")
  await settle()
  expect(note()?.textContent).toBe("Shown to your team.")
})

test("every field's label names its control", () => {
  const { find } = mount()
  const named = [...find("form").querySelectorAll("label")].map((label) => [
    label.textContent,
    !!label.htmlFor && !!document.getElementById(label.htmlFor),
  ])
  expect(named).toEqual(
    ["Name", "Seats", "Bio", "Site", "Role", "Plan", "First", "Second", "I agree", "Alerts"].map(
      (text) => [text, true],
    ),
  )
  const group = find("[role=radiogroup]")
  expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("Plan")
})

test("one send at a time: a second one while the first is out does nothing", async () => {
  const answer = Promise.withResolvers<void>()
  const sent: string[] = []
  const { find, send } = mount({
    onSubmit: ({ name }) => {
      sent.push(name)
      return answer.promise
    },
  })
  send()
  send()
  await settle()
  send()
  await settle()
  const button = find("[type=submit]")
  expect(button.getAttribute("aria-disabled")).toBe("true")
  expect(button.querySelector("[role=status]")).toBeTruthy()
  answer.resolve()
  await settle()
  expect(sent).toEqual(["Jane Roe"])
  expect(button.getAttribute("aria-disabled")).toBe("false")
  send()
  await settle()
  expect(sent).toEqual(["Jane Roe", "Jane Roe"])
})

test("a rule over two fields is checked again at each send, whichever of them changed", async () => {
  const sent: string[] = []
  const { alerts, send, type } = mount({
    onSubmit: ({ name }) => sent.push(name),
    schema: formSchema.check(
      z.refine(({ name, site }) => name === site, { error: "They differ.", path: ["site"] }),
    ),
  })
  send()
  await settle()
  expect(alerts()).toEqual(["They differ."])
  type("[name=name]", GOOD.site)
  send()
  await settle()
  expect(sent).toEqual([GOOD.site])
})

test.each([
  ["development", "No field on screen shows: role"],
  ["production", undefined],
])("in %s, a send stopped by a field that is not on the page says %s", async (mode, message) => {
  const { NODE_ENV } = process.env
  ends.push(() => Object.assign(process.env, { NODE_ENV }))
  Object.assign(process.env, { NODE_ENV: mode })
  const { find } = mount({ hide: "role", values: { ...GOOD, role: "" } })
  const button = find("[type=submit]")
  // WHY: bun test fails on any unhandled rejection, so the test calls the form's own handler, read off React's tree, and awaits what it throws.
  let fiber = Object.entries<any>(button).find(([key]) => key.startsWith("__reactFiber$"))![1]
  while (fiber.type !== "form") fiber = fiber.return
  const event = { currentTarget: find("form"), preventDefault: () => {} }
  const outcome = await fiber.memoizedProps.onSubmit(event).catch((error: Error) => error.message)
  expect(outcome).toBe(message)
  await settle()
})

test("a number field holds a number, and an empty one holds nothing, never 0", async () => {
  const sent: unknown[] = []
  const { alerts, send, type } = mount({ onSubmit: ({ seats }) => sent.push(seats) })
  type("[name=seats]", "12")
  send()
  await settle()
  type("[name=seats]", "")
  send()
  await settle()
  expect(sent).toEqual([12])
  expect(alerts()).toEqual(["Enter a number of seats."])
})

test.each([
  ["our own sentence", new UserError("That rule is on the list."), "That rule is on the list."],
  [
    "none of a library's words",
    new TypeError("Failed to fetch"),
    "Something went wrong. Try again.",
  ],
])("a send that throws shows %s and lets nothing escape", async (_, thrown, words) => {
  const shown: unknown[] = []
  const { add } = toast
  toast.add = (options: { title?: unknown }) => {
    shown.push(options.title)
    return ""
  }
  ends.push(() => {
    toast.add = add
  })
  const { find, send } = mount({
    onSubmit: () => {
      throw thrown
    },
  })
  send()
  await settle()
  expect(shown).toEqual([words])
  expect(find("[type=submit]").getAttribute("aria-disabled")).toBe("false")
})

test.each([
  ["goes out with an early send", true],
  ["waits for a later one", false],
])("text typed before the page is ready is kept, and %s", async (_, isEarly) => {
  const sent: (typeof GOOD)[] = []
  const Trial = () => {
    const form = useForm({
      defaultValues: { ...GOOD, name: "", bio: "", seats: undefined },
      onSubmit: ({ value }: { value: typeof GOOD }) => sent.push(value),
      validators: { onSubmit: formSchema },
    })
    return h(
      Form,
      { form },
      ...FIELDS.map(([name, Field, own]) =>
        h(form.Field, {
          name,
          children: (field: unknown) => h(Field, { field, ...own }),
          key: name,
        }),
      ),
      h(SubmitButton, { form }, "Save"),
    )
  }
  const host = document.body.appendChild(document.createElement("div"))
  host.innerHTML = renderToString(h(Trial))
  // WHY: a script set through innerHTML does not run, and React's own one is what keeps an early send.
  for (const script of host.querySelectorAll("script")) new Function(script.textContent!)()
  const find = (selector: string) => host.querySelector<HTMLInputElement>(selector)!
  find("[name=name]").value = "Ada"
  find("[name=seats]").value = "7"
  find("[name=bio]").value = "Counts."
  const send = () =>
    find("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  if (isEarly) expect(send()).toBe(false)
  const root = hydrateRoot(host, h(Trial))
  ends.push(() => {
    flushSync(() => root.unmount())
    host.remove()
  })
  await settle()
  if (!isEarly) {
    expect(sent).toEqual([])
    send()
  }
  // WHY: React runs an early send in a later task, which a busy machine is slow to reach.
  while (!sent.length) await settle()
  expect(sent).toEqual([{ ...GOOD, name: "Ada", bio: "Counts.", seats: 7 }])
  expect(["name", "seats", "bio"].map((name) => find(`[name=${name}]`).value)).toEqual([
    "Ada",
    "7",
    "Counts.",
  ])
})

// WHY: a dialog that renders the form as its own box moves the focus and closes through this ref.
test("a ref given to the form holds the form", () => {
  const ref: { current: HTMLFormElement | null } = { current: null }
  const Trial = () => h(Form, { form: useForm({ defaultValues: GOOD }), ref })
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  ends.push(() => {
    flushSync(() => root.unmount())
    host.remove()
  })
  flushSync(() => root.render(h(Trial)))
  expect(ref.current).toBe(host.querySelector("form"))
})
