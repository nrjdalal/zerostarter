import { describe, expect, test } from "bun:test"

const dialog = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/access-dialog.tsx", import.meta.url),
).text()

describe("social sign-in", () => {
  test("sends a failed callback back to the page it started on, not to the API root", () => {
    const calls = dialog.split("authClient.signIn.social(").slice(1)
    expect(calls.length).toBe(2)
    for (const call of calls) {
      expect(call.slice(0, call.indexOf("})"))).toContain(
        "errorCallbackURL: `${config.app.url}${pathname}`",
      )
    }
  })
})

describe("the failed sign-in alert", () => {
  test("shows inline in the dialog when the shell passes failed", () => {
    expect(dialog).toContain(`from "@/components/ui/alert"`)
    expect(dialog).toContain("{failed && (")
    expect(dialog).toContain("Sign-in failed. Please try again.")
  })
})
