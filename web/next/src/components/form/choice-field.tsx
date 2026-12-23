"use client"

import { FieldRow, FieldSetRow, useFieldContext } from "@/components/form/field-row"
import type { Option, RowProps } from "@/components/form/field-row"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"

type GroupProps = RowProps & { className?: string; options: readonly Option[] }

export const CheckboxField = (props: RowProps) => {
  const field = useFieldContext<boolean>()
  return (
    <FieldRow {...props} orientation="horizontal">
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

export const SwitchField = (props: RowProps) => {
  const field = useFieldContext<boolean>()
  return (
    <FieldRow {...props} orientation="horizontal">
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

export const RadioGroupField = ({ className, options, ...props }: GroupProps) => {
  const field = useFieldContext<string>()
  return (
    <FieldSetRow {...props}>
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
