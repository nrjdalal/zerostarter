"use client"
"use no memo"

// WHY: React Compiler's caching in form.tsx, field-row.tsx and text-field.tsx adds about 0.7 KB to a page with a form, and no field reads stale with it on, so this is for size alone.

import { useSelector } from "@tanstack/react-form"
import type { AnyFormApi } from "@tanstack/react-form"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"

export const Form = ({
  form,
  ...props
}: Omit<ComponentProps<"form">, "form" | "onSubmit"> & { form: AnyFormApi }) => (
  <form
    noValidate
    {...props}
    onSubmit={async (e) => {
      e.preventDefault()
      const { currentTarget } = e
      if (form.state.isSubmitting) return
      // WHY: the library drops a schema's error only as that field changes, so a rule over two fields would hold a right form back.
      form.validate("submit")
      try {
        await form.handleSubmit()
      } catch (error) {
        toast.add({
          title: error instanceof Error ? error.message : "Request failed",
          type: "error",
        })
      }
      const invalid = currentTarget.querySelector<HTMLElement>("[aria-invalid=true]")
      invalid?.focus()
      if (invalid || process.env.NODE_ENV === "production") return
      const missing = Object.keys(form.state.errorMap.onSubmit ?? {}).filter(Boolean)
      if (missing.length) throw new Error(`No field on screen shows: ${missing}`)
    }}
  />
)

export const SubmitButton = ({
  children,
  disabled,
  form,
  ...props
}: Omit<ComponentProps<typeof Button>, "form"> & { form: AnyFormApi }) => {
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting)
  return (
    <Button {...props} type="submit" disabled={disabled || isSubmitting} focusableWhenDisabled>
      {isSubmitting && <Spinner />}
      {children}
    </Button>
  )
}
