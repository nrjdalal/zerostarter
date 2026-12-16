import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import type { AnyFormApi } from "@tanstack/react-form"

import { z } from "@/lib/zod"

export type SubmitForm = Pick<AnyFormApi, "handleSubmit" | "reset" | "store" | "validate">

// WHY: TanStack Form keeps one error per validator source and lists them all, so a schema on both onBlur and onChange shows a corrected field's old error; onBlur alone stays quiet while typing and still runs on submit.
export const formValidators = <TSchema>(schema: TSchema) => ({ onBlur: schema })

// WHY: a schema's own message would also word its length issue, so it words the shape issue alone and the length reads as zod.ts sets it.
export const emailField = z
  .email({
    error: (issue) =>
      issue.code === "invalid_format" ? "Please enter a valid email address." : undefined,
  })
  .check(z.maxLength(MAX_EMAIL_LENGTH))

export const submitError = async (form: Pick<SubmitForm, "handleSubmit" | "validate">) => {
  try {
    // WHY: a first submit stops without validating while an old blur error stands, so a value corrected before the field loses focus would not send; validating first clears that error.
    await form.validate("blur")
    await form.handleSubmit()
    return null
  } catch (error) {
    return error instanceof Error && error.message
      ? error.message
      : "Something went wrong. Please try again."
  }
}
