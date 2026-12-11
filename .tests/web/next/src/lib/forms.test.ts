import { describe, expect, test } from "bun:test"

import { MAX_EMAIL_LENGTH } from "../../../../../packages/config/src/limits"
import {
  capLength,
  emailField,
  floorLength,
  formValidators,
  submitError,
} from "../../../../../web/next/src/lib/forms"
import { z } from "../../../../../web/next/src/lib/zod"

type RealForm = Parameters<typeof submitError>[0] & {
  mount: () => void
  setFieldValue: (name: "email", value: string) => void
  state: { canSubmit: boolean }
}

// WHY: the type check does not follow react-form's re-export of form-core through the workspace link, so the real class is typed by the members the test uses.
const { FormApi } =
  (await import("../../../../../web/next/node_modules/@tanstack/react-form")) as unknown as {
    FormApi: new (options: object) => RealForm
  }

const messages = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message)

describe("the shared email field", () => {
  test("names the length limit for an address one character too long, not its shape", () => {
    const long = `${"a".repeat(MAX_EMAIL_LENGTH - "@example.com".length + 1)}@example.com`
    expect(long.length).toBe(MAX_EMAIL_LENGTH + 1)
    expect(messages(emailField.safeParse(long))).toEqual([
      `Use ${MAX_EMAIL_LENGTH} characters or fewer.`,
    ])
  })

  test("keeps its own message for an address with no valid shape", () => {
    expect(messages(emailField.safeParse("not-an-email"))).toEqual([
      "Please enter a valid email address.",
    ])
  })
})

describe("capLength", () => {
  test("refuses an over-long value with one message and stops the checks after it", () => {
    const rule = z.string().check(
      capLength(4),
      z.refine(() => false, { message: "never shown" }),
    )
    expect(messages(rule.safeParse("abcde"))).toEqual(["Use 4 characters or fewer."])
  })
})

describe("floorLength", () => {
  test("refuses a too-short value with a plain message", () => {
    expect(messages(z.string().check(floorLength(2)).safeParse("A"))).toEqual([
      "Use 2 characters or more.",
    ])
  })
})

describe("formValidators", () => {
  test("validates from onBlur alone", () => {
    expect(Object.keys(formValidators(z.string()))).toEqual(["onBlur"])
  })
})

describe("submitError", () => {
  const form = (handleSubmit: () => Promise<void>) => ({ handleSubmit, validate: async () => ({}) })

  test("submits a value corrected after its blur error, while the field keeps focus", async () => {
    const sent: string[] = []
    const real = new FormApi({
      defaultValues: { email: "" },
      onSubmit: ({ value }: { value: { email: string } }) => void sent.push(value.email),
      validators: formValidators(z.object({ email: emailField })),
    })
    real.mount()
    real.setFieldValue("email", "not-an-email")
    await real.validate("blur")
    expect(real.state.canSubmit).toBe(false)
    real.setFieldValue("email", "ada@example.com")
    expect(await submitError(real)).toBeNull()
    expect(sent).toEqual(["ada@example.com"])
  })

  test("returns the message a failed submit throws, so it reaches the error line and escapes nowhere", async () => {
    expect(
      await submitError(
        form(async () => {
          throw new TypeError("Failed to fetch")
        }),
      ),
    ).toBe("Failed to fetch")
  })

  test("returns null once the submit succeeds", async () => {
    expect(await submitError(form(async () => {}))).toBeNull()
  })

  test("falls back to a plain message for a throw that carries none", async () => {
    expect(
      await submitError(
        form(async () => {
          throw "nope"
        }),
      ),
    ).toBe("Something went wrong. Please try again.")
  })
})
