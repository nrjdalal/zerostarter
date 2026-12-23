"use client"

import type { ComponentProps } from "react"

import { FieldRow } from "@/components/form/field-row"
import type { OwnProps, RowProps } from "@/components/form/field-row"
import { Input } from "@/components/ui/input"

export const NumberField = ({
  description,
  field,
  hideLabel,
  label,
  ...props
}: Omit<ComponentProps<typeof Input>, OwnProps> & RowProps<number | undefined>) => (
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
