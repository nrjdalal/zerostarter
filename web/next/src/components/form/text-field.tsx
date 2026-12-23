"use client"

import type { ComponentProps } from "react"

import { FieldRow, useFieldContext } from "@/components/form/field-row"
import type { RowProps } from "@/components/form/field-row"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupInput } from "@/components/ui/input-group"
import { Textarea } from "@/components/ui/textarea"

type Own = keyof RowProps | "id" | "name" | "onBlur" | "onChange" | "value"
type InputProps = Omit<ComponentProps<typeof Input>, Own> & RowProps

const GroupedInput = ({ children, ...props }: ComponentProps<typeof Input>) =>
  children ? (
    <InputGroup>
      <InputGroupInput {...props} />
      {children}
    </InputGroup>
  ) : (
    <Input {...props} />
  )

export const TextField = ({ description, hideLabel, label, ...props }: InputProps) => {
  const field = useFieldContext<string>()
  return (
    <FieldRow {...props} description={description} hideLabel={hideLabel} label={label}>
      {(control) => (
        <GroupedInput
          {...props}
          {...control}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
        />
      )}
    </FieldRow>
  )
}

export const NumberField = ({ description, hideLabel, label, ...props }: InputProps) => {
  const field = useFieldContext<number | undefined>()
  return (
    <FieldRow {...props} description={description} hideLabel={hideLabel} label={label}>
      {(control) => (
        <GroupedInput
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
}

export const TextareaField = ({
  description,
  hideLabel,
  label,
  ...props
}: Omit<ComponentProps<typeof Textarea>, Own | "children"> & RowProps) => {
  const field = useFieldContext<string>()
  return (
    <FieldRow {...props} description={description} hideLabel={hideLabel} label={label}>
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
}
