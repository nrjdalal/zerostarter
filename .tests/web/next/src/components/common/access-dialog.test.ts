import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const dialog = await Bun.file(fromRoot("web/next/src/components/common/access-dialog.tsx")).text()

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

test("the sign-in dialog's spinners and icons sit at their defaults", () => {
  expect(dialog).not.toContain("<Spinner className")
  expect(dialog).not.toContain('<RiGithubFill className="size-5"')
  expect(dialog).not.toContain('<RiGoogleFill className="size-5"')
})
