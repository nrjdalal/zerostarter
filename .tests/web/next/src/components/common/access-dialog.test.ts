import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const dialog = await Bun.file(fromRoot("web/next/src/components/common/access-dialog.tsx")).text()

test.each(["magicLink", "social"])(
  "a %s sign-in that fails comes back to the page it started on, not to the API root",
  (method) => {
    const calls = dialog.split(`.${method}({`).slice(1)
    expect(calls.length).toBe(1)
    for (const call of calls) {
      expect(call.slice(0, call.indexOf("})"))).toContain(
        "errorCallbackURL: `${config.app.url}${pathname}`",
      )
    }
  },
)

test("a social sign-in that fails says why and frees its button", () => {
  const start = dialog.indexOf("const signInWith")
  const handler = dialog.slice(start, dialog.indexOf("const form = ", start))
  expect(handler).toContain(".catch(() => ({ error: new UserError(NO_CONNECTION) }))")
  expect(handler.trimEnd().endsWith("setLoader(null)\n  }")).toBe(true)
  for (const provider of [`"github", "GitHub"`, `"google", "Google"`])
    expect(dialog).toContain(`onClick={() => signInWith(${provider})}`)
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
