import { beforeEach, expect, mock, test } from "bun:test"

const added: unknown[] = []

const real = { ...(await import("../../../../../web/next/src/components/ui/toast")) }

// WHY: Bun applies a mock.module to every test file in the run, so the mock keeps the real module's exports and replaces only toast.
mock.module("@/components/ui/toast", () => ({
  ...real,
  toast: { ...real.toast, add: (o: unknown) => added.push(o) },
}))

const { toastError } = await import("../../../../../web/next/src/lib/toast-error")

beforeEach(() => {
  added.length = 0
})

test("a non-empty string is the title", () => {
  toastError("Already on the list", "Fallback")
  expect(added).toEqual([{ title: "Already on the list", type: "error" }])
})

test("an error's message is the title", () => {
  toastError(new Error("No access"), "Fallback")
  expect(added).toEqual([{ title: "No access", type: "error" }])
})

test("anything else shows the fallback", () => {
  toastError(undefined, "Fallback")
  toastError("", "Fallback")
  toastError({ message: "" }, "Fallback")
  expect(added).toEqual(Array(3).fill({ title: "Fallback", type: "error" }))
})
