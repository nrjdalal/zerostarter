"use client"

import type { ComponentProps } from "react"

import { FieldRow } from "@/components/form/field-row"
import type { OwnProps, RowProps } from "@/components/form/field-row"
import { Textarea } from "@/components/ui/textarea"

export const TextareaField = ({
  description,
  field,
  hideLabel,
  label,
  ...props
}: Omit<ComponentProps<typeof Textarea>, OwnProps> & RowProps<string>) => (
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
