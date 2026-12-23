"use client"

import { FieldRow } from "@/components/form/field-row"
import type { Option, RowProps } from "@/components/form/field-row"
import { Field, FieldLabel } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

export const RadioGroupField = ({
  className,
  field,
  options,
  ...props
}: RowProps<string> & { className?: string; options: readonly Option[] }) => (
  <FieldRow {...props} field={field}>
    {({ "aria-invalid": isInvalid, ...control }) => (
      <RadioGroup
        {...control}
        aria-labelledby={`${control.id}-label`}
        className={className}
        value={field.state.value}
        onValueChange={(value: string) => field.handleChange(value)}
      >
        {options.map(({ disabled, label, value }) => (
          <Field key={value} data-disabled={disabled || control.disabled} orientation="horizontal">
            <RadioGroupItem
              aria-invalid={isInvalid}
              disabled={disabled}
              id={`${control.id}-${value}`}
              value={value}
            />
            <FieldLabel htmlFor={`${control.id}-${value}`}>{label}</FieldLabel>
          </Field>
        ))}
      </RadioGroup>
    )}
  </FieldRow>
)
