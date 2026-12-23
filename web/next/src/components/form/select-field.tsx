"use client"

import { FieldRow } from "@/components/form/field-row"
import type { Option, RowProps } from "@/components/form/field-row"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type Options = readonly Option[] | readonly { items: readonly Option[]; label: string }[]

const toItem = ({ label, ...option }: Option) => (
  <SelectItem key={option.value} {...option}>
    {label}
  </SelectItem>
)

export const SelectField = ({
  className = "w-full",
  field,
  options,
  placeholder,
  ...props
}: RowProps<string> & { className?: string; options: Options; placeholder?: string }) => {
  return (
    <FieldRow {...props} field={field}>
      {({ disabled, name, readOnly, required, ...control }) => (
        <Select
          disabled={disabled}
          items={options}
          name={name}
          onValueChange={(value) => field.handleChange(value ?? "")}
          readOnly={readOnly}
          required={required}
          value={field.state.value || null}
        >
          <SelectTrigger {...control} className={className}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) =>
              "items" in option ? (
                <SelectGroup key={option.label}>
                  <SelectLabel>{option.label}</SelectLabel>
                  {option.items.map(toItem)}
                </SelectGroup>
              ) : (
                toItem(option)
              ),
            )}
          </SelectContent>
        </Select>
      )}
    </FieldRow>
  )
}
