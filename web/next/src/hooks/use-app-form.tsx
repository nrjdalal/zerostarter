"use client"

import { createFormHook, useSelector } from "@tanstack/react-form"
import type { ComponentProps } from "react"

import { fieldContext, formContext, useFormContext } from "@/components/form/field-row"
import { NumberField, TextareaField, TextField } from "@/components/form/text-field"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const Form = ({
  onSubmit,
  ...props
}: Omit<ComponentProps<"form">, "onSubmit"> & { onSubmit?: () => unknown }) => {
  const form = useFormContext()
  return (
    <form
      noValidate
      {...props}
      onSubmit={async (e) => {
        e.preventDefault()
        const { currentTarget } = e
        if (form.state.isSubmitting) return
        await (onSubmit ?? form.handleSubmit)()
        const invalid = currentTarget.querySelector<HTMLElement>("[aria-invalid=true]")
        invalid?.focus()
        const missing = Object.keys(form.state.errorMap.onDynamic ?? {}).filter(Boolean)
        if (!invalid && !onSubmit && missing.length)
          throw new Error(`No field on screen shows: ${missing}`)
      }}
    />
  )
}

const SubmitButton = ({ children, disabled, ...props }: ComponentProps<typeof Button>) => {
  const form = useFormContext()
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting)
  return (
    <Button {...props} type="submit" disabled={disabled || isSubmitting} focusableWhenDisabled>
      {isSubmitting && <Spinner />}
      {children}
    </Button>
  )
}

export const { useAppForm } = createFormHook({
  fieldComponents: { NumberField, TextareaField, TextField },
  fieldContext,
  formComponents: { Form, SubmitButton },
  formContext,
})
