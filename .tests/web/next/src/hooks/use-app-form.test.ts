import { afterAll, afterEach, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement: h } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
const { revalidateLogic } = await import(
  Bun.resolveSync("@tanstack/react-form", fromRoot("web/next"))
)
const { CheckboxField, RadioGroupField, SwitchField } =
  await import("../../../../../web/next/src/components/form/choice-field")
const { SelectField } = await import("../../../../../web/next/src/components/form/select-field")
const { useAppForm } = await import("../../../../../web/next/src/hooks/use-app-form")
const { z } = await import("../../../../../web/next/src/lib/zod")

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
})

const options = [
  { label: "First", value: "first" },
  { label: "Second", value: "second" },
]

const FIELDS: [name: string, children: (field: any, words: object) => unknown][] = [
  [
    "name",
    (field, words) =>
      h(field.TextField, { description: "Shown to your team.", label: "Name", ...words }),
  ],
  ["seats", (field, words) => h(field.NumberField, { label: "Seats", ...words })],
  ["bio", (field, words) => h(field.TextareaField, { label: "Bio", ...words })],
  ["role", (_, words) => h(SelectField, { label: "Role", options, ...words })],
  ["plan", (_, words) => h(RadioGroupField, { label: "Plan", options, ...words })],
  ["agree", (_, words) => h(CheckboxField, { label: "I agree", ...words })],
  ["alerts", (_, words) => h(SwitchField, { label: "Alerts", ...words })],
]

const GOOD = {
  name: "Jane Roe",
  agree: true,
  alerts: false,
  bio: "Writes code.",
  plan: "first",
  role: "second",
  seats: 3 as number | undefined,
}
const EMPTY = { ...GOOD, name: "", agree: false, bio: "", plan: "", role: "", seats: undefined }

const ends: (() => void)[] = []
afterEach(() => {
  for (const end of ends.splice(0)) end()
})

const mount = ({
  hide,
  onSubmit = () => {},
  values = GOOD,
  words = {},
}: {
  hide?: string
  onSubmit?: (value: typeof GOOD) => unknown
  values?: typeof GOOD
  words?: object
} = {}) => {
  const Trial = () => {
    const form = useAppForm({
      defaultValues: values,
      onSubmit: ({ value }: { value: typeof GOOD }) => onSubmit(value),
      validationLogic: revalidateLogic(),
      validators: { onDynamic: formSchema },
    })
    return h(
      form.AppForm,
      null,
      h(
        form.Form,
        null,
        ...FIELDS.filter(([name]) => name !== hide).map(([name, children]) =>
          h(form.AppField, {
            name,
            children: (field: unknown) => children(field, words),
            key: name,
          }),
        ),
        h(form.SubmitButton, null, "Save"),
      ),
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
])("%s reaches all seven kinds of field", (word, selector) => {
  const reached = (words: object) => {
    const { find } = mount({ words })
    return [...find("form").querySelectorAll("[data-slot=field], [data-slot=field-set]")]
      .filter((row) => !row.parentElement!.closest("[data-slot=field-set]"))
      .map((row) => !!row.querySelector(selector))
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
  expect(find("form").querySelectorAll("label.sr-only, legend.sr-only").length).toBe(7)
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
    ["Name", "Seats", "Bio", "Role", "First", "Second", "I agree", "Alerts"].map((text) => [
      text,
      true,
    ]),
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

test("a send stopped by a field that is not on the page names the field", async () => {
  const { find } = mount({ hide: "role", values: { ...GOOD, role: "" } })
  const button = find("[type=submit]")
  // WHY: bun test fails on any unhandled rejection, so the test calls the form's own handler, read off React's tree, and awaits what it throws.
  let fiber = Object.entries<any>(button).find(([key]) => key.startsWith("__reactFiber$"))![1]
  while (fiber.type !== "form") fiber = fiber.return
  const event = { currentTarget: find("form"), preventDefault: () => {} }
  await expect(fiber.memoizedProps.onSubmit(event)).rejects.toThrow(
    "No field on screen shows: role",
  )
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
