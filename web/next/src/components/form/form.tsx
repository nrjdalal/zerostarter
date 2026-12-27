"use client"
"use no memo"

// WHY: React Compiler's caching in form.tsx, field-row.tsx and text-field.tsx adds about 0.7 KB to a page with a form, and no field reads stale with it on, so this is for size alone.

import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { useSelector } from "@tanstack/react-form"
import type { AnyFormApi } from "@tanstack/react-form"
import { useLayoutEffect, useRef } from "react"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { errorText } from "@/lib/error-text"

const TYPED = "input:not([type=checkbox], [type=file], [type=radio]), textarea"

export const Form = ({
  form,
  ...props
}: Omit<ComponentProps<"form">, "action" | "form" | "onSubmit"> & {
  form: AnyFormApi
}) => {
  const ref = useRef<HTMLFormElement>(null)

  // WHY: text typed before the page is ready is in the input alone, and the first render after that would clear it.
  useLayoutEffect(() => {
    for (const input of ref.current!.querySelectorAll<HTMLInputElement>(TYPED)) {
      const { defaultValue, name, type, value, valueAsNumber } = input
      if (!name || value === defaultValue) continue
      const number = Number.isNaN(valueAsNumber) ? undefined : valueAsNumber
      form.setFieldValue(name, type === "number" ? number : value)
    }
  }, [form])

  const send = async () => {
    if (form.state.isSubmitting) return
    // WHY: the library drops a schema's error only as that field changes, so a rule over two fields would hold a right form back.
    form.validate("submit")
    const element = ref.current!
    try {
      await form.handleSubmit()
    } catch (error) {
      toast.add({ title: errorText(error), type: "error" })
    }
    const invalid = element.querySelector<HTMLElement>("[aria-invalid=true]")
    invalid?.focus()
    if (invalid || process.env.NODE_ENV === "production") return
    const missing = Object.keys(form.state.errorMap.onSubmit ?? {}).filter(Boolean)
    if (missing.length) throw new Error(`No field on screen shows: ${missing}`)
  }

  // WHY: a dialog that renders this form gives it a ref of its own, and `useRender` keeps both.
  return useRender({
    defaultTagName: "form",
    props: mergeProps<"form">({ noValidate: true }, props, {
      // WHY: React keeps a send made before the page is ready and runs it through `action` alone.
      action: send,
      onSubmit: (e) => {
        e.preventDefault()
        return send()
      },
    }),
    ref,
  })
}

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
