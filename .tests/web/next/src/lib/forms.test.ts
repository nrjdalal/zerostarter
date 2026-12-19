import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { MAX_EMAIL_LENGTH } from "../../../../../packages/config/src/limits"
import {
  emailField,
  formValidators,
  showsError,
  submitError,
} from "../../../../../web/next/src/lib/forms"
import { z } from "../../../../../web/next/src/lib/zod"

type RealForm = Parameters<typeof submitError>[0] & {
  mount: () => void
  setFieldValue: (name: "email", value: string) => void
  state: { canSubmit: boolean }
}

// WHY: the type check does not follow react-form's re-export of form-core through the workspace link, so the real class is typed by the members the test uses.
type RealField = {
  form: RealForm
  handleBlur: () => void
  mount: () => void
  state: { meta: { isDirty: boolean; isTouched: boolean; isValid: boolean } }
  store: { subscribe: (listener: () => void) => void }
}

const { FieldApi, FormApi } =
  (await import("../../../../../web/next/node_modules/@tanstack/react-form")) as unknown as {
    FieldApi: new (options: object) => RealField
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

describe("formValidators", () => {
  test("validates from onBlur alone", () => {
    expect(Object.keys(formValidators(z.string()))).toEqual(["onBlur"])
  })
})

describe("showsError", () => {
  const meta = { isDirty: false, isTouched: true, isValid: false }
  const form = (submissionAttempts: number) => ({ state: { submissionAttempts } }) as never

  test("keeps a blur error hidden on a field the visitor never typed in, so a dialog does not grow under the pointer", () => {
    expect(showsError(meta, form(0))).toBe(false)
  })

  test("shows the error once the field holds a typed value or a submit was tried", () => {
    expect(showsError({ ...meta, isDirty: true }, form(0))).toBe(true)
    expect(showsError(meta, form(1))).toBe(true)
  })

  test("shows nothing for a valid or untouched field", () => {
    expect(showsError({ ...meta, isDirty: true, isValid: true }, form(1))).toBe(false)
    expect(showsError({ ...meta, isDirty: true, isTouched: false }, form(1))).toBe(false)
  })

  test("shows a blurred empty field's error on the first submit, since the field re-renders once the attempt counts", async () => {
    const sent: string[] = []
    const real = new FormApi({
      defaultValues: { email: "" },
      onSubmit: ({ value }: { value: { email: string } }) => void sent.push(value.email),
      validators: formValidators(z.object({ email: emailField })),
    })
    real.mount()
    const field = new FieldApi({ name: "email", form: real })
    field.mount()
    field.handleBlur()
    await Promise.resolve()
    const shown: boolean[] = []
    field.store.subscribe(() => void shown.push(showsError(field.state.meta, field.form as never)))
    expect(await submitError(real)).toBeNull()
    expect(sent).toEqual([])
    expect(shown.at(-1)).toBe(true)
  })

  test("every web form field decides its error through it", async () => {
    const root = join(import.meta.dir, "../../../../../web/next/src")
    const raw: string[] = []
    for await (const file of new Bun.Glob("**/*.tsx").scan({ cwd: root })) {
      if ((await Bun.file(join(root, file)).text()).includes("meta.isTouched && !")) raw.push(file)
    }
    expect(raw).toEqual([])
  })
})

describe("submitError", () => {
  const form = (handleSubmit: () => Promise<void>) =>
    ({
      handleSubmit,
      state: { isValid: true },
      validate: async () => ({}),
    }) as unknown as Parameters<typeof submitError>[0]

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
