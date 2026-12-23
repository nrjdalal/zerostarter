"use client"

import { useSelector } from "@tanstack/react-form"
import type { AnyFormApi } from "@tanstack/react-form"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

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
      await form.handleSubmit()
      const invalid = currentTarget.querySelector<HTMLElement>("[aria-invalid=true]")
      invalid?.focus()
      if (invalid || process.env.NODE_ENV === "production") return
      const missing = Object.keys(form.state.errorMap.onDynamic ?? {}).filter(Boolean)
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
