"use client"

import { createFormHookContexts, useSelector } from "@tanstack/react-form"
import { useId } from "react"
import type { ComponentProps, ReactNode } from "react"

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"

export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts()

export type Option = { disabled?: boolean; label: string; value: string }
export type Options = readonly Option[] | readonly { items: readonly Option[]; label: string }[]

export type RowProps = {
  description?: ReactNode
  disabled?: boolean
  hideLabel?: boolean
  label: ReactNode
  readOnly?: boolean
  required?: boolean
}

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

const useRow = ({ description, disabled, hideLabel, label, readOnly, required }: RowProps) => {
  const id = useId()
  const field = useFieldContext()
  const isSubmitting = useSelector(field.form.store, (state) => state.isSubmitting)
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
  const control: Control = {
    id,
    name: field.name,
    "aria-describedby": isInvalid || description ? `${id}-note` : undefined,
    "aria-invalid": isInvalid,
    disabled,
    onBlur: field.handleBlur,
    readOnly: readOnly || isSubmitting,
    required,
  }
  return {
    control,
    label: {
      id: `${id}-label`,
      children: (
        <>
          {label}
          {required && <span aria-hidden="true">*</span>}
        </>
      ),
      className: hideLabel ? "sr-only" : undefined,
    },
    note: isInvalid ? (
      <FieldError id={`${id}-note`} errors={field.state.meta.errors} />
    ) : (
      description && <FieldDescription id={`${id}-note`}>{description}</FieldDescription>
    ),
  }
}

export const FieldRow = ({
  children,
  orientation = "vertical",
  ...props
}: RowProps & {
  children: (control: Control) => ReactNode
  orientation?: ComponentProps<typeof Field>["orientation"]
}) => {
  const { control, label, note } = useRow(props)
  return (
    <Field
      data-disabled={control.disabled}
      data-invalid={control["aria-invalid"]}
      orientation={orientation}
    >
      {orientation === "vertical" ? (
        <>
          <FieldLabel {...label} htmlFor={control.id} />
          {children(control)}
          {note}
        </>
      ) : (
        <>
          <FieldContent>
            <FieldLabel {...label} htmlFor={control.id} />
            {note}
          </FieldContent>
          {children(control)}
        </>
      )}
    </Field>
  )
}

export const FieldSetRow = ({
  children,
  ...props
}: RowProps & { children: (control: Control) => ReactNode }) => {
  const { control, label, note } = useRow(props)
  return (
    <FieldSet
      data-invalid={control["aria-invalid"]}
      className="data-[invalid=true]:text-destructive"
    >
      <FieldLegend {...label} variant="label" />
      {children(control)}
      {note}
    </FieldSet>
  )
}
