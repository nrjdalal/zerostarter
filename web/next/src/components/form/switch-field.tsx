"use client"

import { FieldRow } from "@/components/form/field-row"
import type { RowProps } from "@/components/form/field-row"
import { Switch } from "@/components/ui/switch"

export const SwitchField = ({ field, ...props }: RowProps<boolean>) => (
  <FieldRow
    {...props}
    field={field}
    row={{ className: "grid grid-cols-[1fr_auto] gap-y-0.5", orientation: "horizontal" }}
  >
    {(control) => (
      <Switch
        {...control}
        checked={field.state.value}
        onCheckedChange={(checked) => field.handleChange(checked)}
      />
    )}
  </FieldRow>
)
