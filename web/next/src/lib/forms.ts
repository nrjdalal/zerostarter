import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import type { AnyFormApi } from "@tanstack/react-form"

import { z } from "@/lib/zod"

export type SubmitForm = Pick<AnyFormApi, "handleSubmit" | "reset" | "state" | "store">

// WHY: one validator source, since TanStack Form keeps an error per source and lists them all.
export const formValidators = <TSchema>(schema: TSchema) => ({ onSubmit: schema })

export const showsError = (meta: { isTouched: boolean; isValid: boolean }) =>
  meta.isTouched && !meta.isValid

// WHY: a schema's own message would also word its length issue, so it words the shape issue alone and the length reads as zod.ts sets it.
export const emailField = z
  .email({
    error: (issue) =>
      issue.code === "invalid_format" ? "Please enter a valid email address." : undefined,
  })
  .check(z.maxLength(MAX_EMAIL_LENGTH))

export const submitError = async (form: Pick<SubmitForm, "handleSubmit">) => {
  try {
    await form.handleSubmit()
    return null
  } catch (error) {
    return error instanceof Error && error.message
      ? error.message
      : "Something went wrong. Please try again."
  }
}
