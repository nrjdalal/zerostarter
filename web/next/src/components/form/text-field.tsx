"use client"
"use no memo"

// WHY: React Compiler's caching in form.tsx, field-row.tsx and text-field.tsx adds about 0.7 KB to a page with a form, and no field reads stale with it on, so this is for size alone.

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
