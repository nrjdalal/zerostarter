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
  test("validates from onSubmit alone, as shadcn's TanStack Form guide", () => {
    expect(Object.keys(formValidators(z.string()))).toEqual(["onSubmit"])
  })
})

describe("showsError", () => {
  const meta = { isTouched: true, isValid: false }

  test("shows an error once its field is touched and invalid", () => {
    expect(showsError(meta)).toBe(true)
    expect(showsError({ ...meta, isValid: true })).toBe(false)
    expect(showsError({ ...meta, isTouched: false })).toBe(false)
  })

  const emailForm = () => {
    const sent: string[] = []
    const form = new FormApi({
      defaultValues: { email: "" },
      onSubmit: ({ value }: { value: { email: string } }) => void sent.push(value.email),
      validators: formValidators(z.object({ email: emailField })),
    })
    form.mount()
    const field = new FieldApi({ name: "email", form })
    field.mount()
    return { field, form, sent }
  }

  test("adds no error on a blur, so a dialog does not grow under the pointer", async () => {
    const { field, form } = emailForm()
    form.setFieldValue("email", "not-an-email")
    field.handleBlur()
    await Promise.resolve()
    expect(showsError(field.state.meta)).toBe(false)
  })

  test("refuses an empty submit and shows the error of a field blurred earlier", async () => {
    const { field, form, sent } = emailForm()
    field.handleBlur()
    const shown: boolean[] = []
    field.store.subscribe(() => void shown.push(showsError(field.state.meta)))
    expect(await submitError(form)).toBeNull()
    expect(sent).toEqual([])
    expect(shown.at(-1)).toBe(true)
  })

  test("sends a value corrected after a refused submit", async () => {
    const { form, sent } = emailForm()
    form.setFieldValue("email", "not-an-email")
    expect(await submitError(form)).toBeNull()
    form.setFieldValue("email", "ada@example.com")
    expect(await submitError(form)).toBeNull()
    expect(sent).toEqual(["ada@example.com"])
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
    ({ handleSubmit }) as unknown as Parameters<typeof submitError>[0]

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
