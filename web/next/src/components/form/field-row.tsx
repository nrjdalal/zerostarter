"use client"
"use no memo"

// WHY: React Compiler's caching in form.tsx, field-row.tsx and text-field.tsx adds about 0.7 KB to a page with a form, and no field reads stale with it on, so this is for size alone.

import { useSelector } from "@tanstack/react-form"
import type { AnyFieldApi, AnyFieldMeta } from "@tanstack/react-form"
import { useId } from "react"
import type { ComponentProps, ReactNode } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"

export type Option = { disabled?: boolean; label: string; value: string }

export type RowProps<T> = {
  description?: ReactNode
  disabled?: boolean
  field: Pick<AnyFieldApi, "form" | "handleBlur" | "name"> & {
    handleChange: (value: T) => void
    state: { meta: AnyFieldMeta; value: T }
  }
  hideLabel?: boolean
  label: ReactNode
  readOnly?: boolean
  required?: boolean
}

export type OwnProps =
  | keyof RowProps<unknown>
  | "children"
  | "id"
  | "name"
  | "onBlur"
  | "onChange"
  | "value"

type Control = {
  "aria-describedby": string | undefined
  "aria-invalid": boolean
  disabled: boolean | undefined
  id: string
  name: string
  onBlur: () => void
  readOnly: boolean | undefined
  required: boolean | undefined
}

export const FieldRow = <T,>({
  children,
  description,
  disabled,
  field,
  hideLabel,
  label,
  readOnly,
  required,
  row,
}: RowProps<T> & {
  children: (control: Control) => ReactNode
  row?: ComponentProps<typeof Field>
}) => {
  const id = useId()
  const isSubmitting = useSelector(field.form.store, (state) => state.isSubmitting)
  const { errors, isTouched, isValid } = field.state.meta
  const isInvalid = isTouched && !isValid
  const noteId = isInvalid || description ? `${id}-note` : undefined
  return (
    <Field {...row} data-disabled={disabled} data-invalid={isInvalid}>
      <FieldLabel id={`${id}-label`} className={hideLabel ? "sr-only" : undefined} htmlFor={id}>
        {label}
        {required && <span aria-hidden="true">*</span>}
      </FieldLabel>
      {children({
        id,
        name: field.name,
        "aria-describedby": noteId,
        "aria-invalid": isInvalid,
        disabled,
        onBlur: field.handleBlur,
        readOnly: readOnly || isSubmitting,
        required,
      })}
      {isInvalid ? (
        <FieldError id={noteId} errors={errors} />
      ) : (
        description && <FieldDescription id={noteId}>{description}</FieldDescription>
      )}
    </Field>
  )
}
