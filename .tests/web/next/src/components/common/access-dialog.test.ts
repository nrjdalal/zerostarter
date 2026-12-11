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

describe("focus", () => {
  test("moves into the dialog on open, so the next Tab never lands on the page behind it", () => {
    expect(dialog).not.toContain("initialFocus={false}")
  })
})
