"use client"

import { FieldRow, FieldSetRow } from "@/components/form/field-row"
import type { Option, RowProps } from "@/components/form/field-row"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"

type GroupProps = RowProps<string> & { className?: string; options: readonly Option[] }

export const CheckboxField = ({ field, ...props }: RowProps<boolean>) => {
  return (
    <FieldRow {...props} field={field} orientation="horizontal">
      {(control) => (
        <Checkbox
          {...control}
          className="order-first"
          checked={field.state.value}
          onCheckedChange={(checked) => field.handleChange(checked)}
        />
      )}
    </FieldRow>
  )
}

export const SwitchField = ({ field, ...props }: RowProps<boolean>) => {
  return (
    <FieldRow {...props} field={field} orientation="horizontal">
      {(control) => (
        <Switch
          {...control}
          checked={field.state.value}
          onCheckedChange={(checked) => field.handleChange(checked)}
        />
      )}
    </FieldRow>
  )
}

export const RadioGroupField = ({ className, field, options, ...props }: GroupProps) => {
  return (
    <FieldSetRow {...props} field={field}>
      {({ "aria-invalid": isInvalid, id, ...control }) => (
        <RadioGroup
          {...control}
          aria-labelledby={`${id}-label`}
          className={className}
          value={field.state.value}
          onValueChange={(value: string) => field.handleChange(value)}
        >
          {options.map(({ disabled, label, value }) => (
            <Field
              key={value}
              data-disabled={disabled || control.disabled}
              orientation="horizontal"
            >
              <RadioGroupItem
                aria-invalid={isInvalid}
                disabled={disabled}
                id={`${id}-${value}`}
                value={value}
              />
              <FieldLabel htmlFor={`${id}-${value}`}>{label}</FieldLabel>
            </Field>
          ))}
        </RadioGroup>
      )}
    </FieldSetRow>
  )
}
