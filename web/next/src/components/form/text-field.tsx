"use client"
"use no memo"

import type { ComponentProps } from "react"

import { FieldRow } from "@/components/form/field-row"
import type { OwnProps, RowProps } from "@/components/form/field-row"
import { Input } from "@/components/ui/input"

export const TextField = ({
  description,
  field,
  hideLabel,
  label,
  ...props
}: Omit<ComponentProps<typeof Input>, OwnProps> & RowProps<string>) => (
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
