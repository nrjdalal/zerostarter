"use client"

import { FieldRow } from "@/components/form/field-row"
import type { RowProps } from "@/components/form/field-row"
import { Checkbox } from "@/components/ui/checkbox"

export const CheckboxField = ({ field, ...props }: RowProps<boolean>) => (
  <FieldRow
    {...props}
    field={field}
    row={{
      className:
        "grid grid-cols-[auto_1fr] items-start gap-y-0.5 *:data-[slot=field-description]:col-start-2 *:data-[slot=field-error]:col-start-2",
      orientation: "horizontal",
    }}
  >
    {(control) => (
      <Checkbox
        {...control}
        className="order-first mt-px"
        checked={field.state.value}
        onCheckedChange={(checked) => field.handleChange(checked)}
      />
    )}
  </FieldRow>
)
