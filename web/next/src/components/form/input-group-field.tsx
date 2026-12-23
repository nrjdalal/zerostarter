"use client"

import type { ComponentProps } from "react"

import { FieldRow } from "@/components/form/field-row"
import type { RowProps } from "@/components/form/field-row"
import { InputGroup, InputGroupInput } from "@/components/ui/input-group"

type Own = keyof RowProps<unknown> | "id" | "name" | "onBlur" | "onChange" | "value"

export const InputGroupField = ({
  children,
  description,
  field,
  hideLabel,
  label,
  ...props
}: Omit<ComponentProps<typeof InputGroupInput>, Own> & RowProps<string>) => {
  return (
    <FieldRow
      {...props}
      description={description}
      field={field}
      hideLabel={hideLabel}
      label={label}
    >
      {(control) => (
        <InputGroup>
          <InputGroupInput
            {...props}
            {...control}
            value={field.state.value}
            onChange={(e) => field.handleChange(e.target.value)}
          />
          {children}
        </InputGroup>
      )}
    </FieldRow>
  )
}
