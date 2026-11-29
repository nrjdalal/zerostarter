import type { StandardSchemaV1 } from "@tanstack/react-form"

const EMAIL =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/

export const signInSchema: StandardSchemaV1<{ email: string }> = {
  "~standard": {
    validate: (value) => {
      const { email } = value as { email: string }
      return EMAIL.test(email)
        ? { value: { email } }
        : { issues: [{ message: "Please enter a valid email address.", path: ["email"] }] }
    },
    vendor: "zerostarter",
    version: 1,
  },
}
