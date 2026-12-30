import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../../../../../dom"
import { fromRoot } from "../../../../../../../../../root"

const writes: string[] = []
const held: (() => void)[] = []
const { createElement, createRoot, flushSync } = await openDom(async (_, init) => {
  if (init?.method !== "PATCH") return Response.json({ data: null })
  writes.push(String(init.body))
  await new Promise<void>((resolve) => held.push(resolve))
  return Response.json({ data: { results: [{ id: "ada", ok: true }] } })
})

// WHY: require.resolve picks the CommonJS build, whose context the component does not read.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { ConsoleRoleProvider } =
  await import("../../../../../../../../../../web/next/src/components/console/role")
const { UserRoleSelect } =
  await import("../../../../../../../../../../web/next/src/app/(console)/console/(access)/users/components/user-role-select")

const fire = async (target: Element, type: string, init: object = {}) => {
  const Kind = type.startsWith("key")
    ? KeyboardEvent
    : type.startsWith("pointer")
      ? PointerEvent
      : MouseEvent
  target.dispatchEvent(new Kind(type, { bubbles: true, cancelable: true, ...init }))
  await Bun.sleep(20)
}

test("only a press on an option saves a role, and the trigger keeps focus while it saves", async () => {
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(
          ConsoleRoleProvider,
          { id: "me", role: "owner" },
          createElement(UserRoleSelect, {
            userId: "ada",
            column: {},
            email: "ada@example.com",
            patch: () => {},
            refresh: () => undefined,
            role: "member",
          }),
        ),
      ),
    ),
  )
  const trigger = container.querySelector<HTMLButtonElement>("[role=combobox]")!
  trigger.focus()
  await Bun.sleep(50)
  await fire(trigger, "keydown", { key: "a" })
  await fire(trigger, "keyup", { key: "a" })
  await Bun.sleep(50)
  expect(writes).toEqual([])

  await fire(trigger, "mousedown", { button: 0 })
  await waitFor(() => document.querySelector("[role=option]"))
  const admin = [...document.querySelectorAll("[role=option]")].find(
    (option) => option.textContent === "admin",
  )!
  await fire(admin, "pointerdown", { pointerType: "mouse" })
  await fire(admin, "mousedown", { button: 0 })
  await fire(admin, "pointerup", { pointerType: "mouse" })
  await fire(admin, "mouseup", { button: 0 })
  await fire(admin, "click", { detail: 1 })
  await waitFor(() => writes.length)
  expect(writes).toHaveLength(1)
  expect(writes[0]).toContain('"role":"admin"')
  expect(document.activeElement).toBe(trigger)
  expect(trigger.disabled).toBe(false)
  expect(trigger.getAttribute("aria-disabled")).toBe("true")
  expect(trigger.getAttribute("aria-readonly")).toBe("true")

  held.forEach((release) => release())
  await Bun.sleep(30)
  flushSync(() => root.unmount())
  container.remove()
})
