"use client"

import type { ComponentProps } from "react"

import { FieldRow } from "@/components/form/field-row"
import type { RowProps } from "@/components/form/field-row"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Own = keyof RowProps<unknown> | "id" | "name" | "onBlur" | "onChange" | "value"
type InputProps<T> = Omit<ComponentProps<typeof Input>, Own | "children"> & RowProps<T>

export const TextField = ({
  description,
  field,
  hideLabel,
  label,
  ...props
}: InputProps<string>) => (
  <FieldRow {...props} description={description} field={field} hideLabel={hideLabel} label={label}>
    {(control) => (
      <Input
        {...props}
        {...control}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
      />
    )}
  </FieldRow>
)

export const NumberField = ({
  description,
  field,
  hideLabel,
  label,
  ...props
}: InputProps<number | undefined>) => (
  <FieldRow {...props} description={description} field={field} hideLabel={hideLabel} label={label}>
    {(control) => (
      <Input
        {...props}
        {...control}
        type="number"
        value={field.state.value ?? ""}
        onChange={({ target: { valueAsNumber } }) =>
          field.handleChange(Number.isNaN(valueAsNumber) ? undefined : valueAsNumber)
        }
      />
    )}
  </FieldRow>
)

export const TextareaField = ({
  description,
  field,
  hideLabel,
  label,
  ...props
}: Omit<ComponentProps<typeof Textarea>, Own | "children"> & RowProps<string>) => (
  <FieldRow {...props} description={description} field={field} hideLabel={hideLabel} label={label}>
    {(control) => (
      <Textarea
        {...props}
        {...control}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
      />
    )}
  </FieldRow>
)
