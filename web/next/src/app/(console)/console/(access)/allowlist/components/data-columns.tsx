"use client"
"use no memo"

import { RiMoreLine } from "@remixicon/react"
import type { ColumnDef } from "@tanstack/react-table"
import type { InferResponseType } from "hono/client"

import { useConsoleRole } from "@/components/console/role"
import { DataTableCellText, DataTableColumnHeader, selectColumn } from "@/components/data-table"
import type { ColumnConfig } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { apiClient } from "@/lib/api/client"
import { copyToClipboard } from "@/lib/clipboard"
import type { Features } from "@/lib/data-table-features"
import { relativeTime } from "@/lib/time"

// Row shape inferred from GET /api/v1/admin/allowlist, so the endpoint cannot drift from these columns.
export type AllowlistRuleRow = InferResponseType<
  typeof apiClient.v1.admin.allowlist.$get
>["data"]["rules"][number]

// This table's layout, colocated with its columns and keyed by column id. Rule floors wide and grows, since a domain and a full address differ a lot in length.
export const allowlistColumnConfig: Record<string, ColumnConfig> = {
  actions: { align: "center", width: 12 },
  actor: { align: "right", extra: 24 },
  createdAt: { align: "right", extra: 15 },
  kind: { align: "right", extra: 8 },
  rule: { extra: 48, flex: true },
  select: { width: 12 },
}

export const allowlistColumns = (
  onDelete: (rule: AllowlistRuleRow) => void,
): ColumnDef<Features, AllowlistRuleRow, unknown>[] => [
  selectColumn((row) => row.value),
  {
    accessorKey: "value",
    cell: ({ column, row }) => (
      <DataTableCellText column={column} className="font-medium">
        {row.original.value}
      </DataTableCellText>
    ),
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    id: "rule",
    meta: { label: "Rule" },
  },
  {
    accessorKey: "actor",
    cell: ({ column, row }) => (
      <DataTableCellText column={column} className="text-muted-foreground">
        {row.original.actor ?? "Seeded"}
      </DataTableCellText>
    ),
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "Added by" },
  },
  {
    accessorKey: "kind",
    cell: ({ column, row }) => (
      <DataTableCellText column={column} className="capitalize">
        {row.original.kind}
      </DataTableCellText>
    ),
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "Kind" },
  },
  {
    accessorKey: "createdAt",
    cell: ({ column, row }) => (
      <DataTableCellText column={column}>
        {relativeTime(row.original.createdAt, new Date())}
      </DataTableCellText>
    ),
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "Added" },
  },
  {
    // Defence in depth, as on the users table: the page is admin-gated, so this branch does not fire today.
    cell: ({ row }) => {
      const { canWrite } = useConsoleRole()
      if (!canWrite) return null
      return (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
            <span className="sr-only">Open menu</span>
            <RiMoreLine />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => copyToClipboard(row.original.value, "Rule copied")}>
                Copy rule
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => onDelete(row.original)}>
                Remove
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
    enableHiding: false,
    enableSorting: false,
    id: "actions",
  },
]
