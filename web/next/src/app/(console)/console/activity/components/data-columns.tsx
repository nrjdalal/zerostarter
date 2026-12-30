"use client"
"use no memo"

import type { ColumnDef } from "@tanstack/react-table"
import type { InferResponseType } from "hono/client"

import { DataTableRowActions, selectColumn, textColumn } from "@/components/data-table"
import type { ColumnConfig } from "@/components/data-table"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { actionLabel, activityJson } from "@/lib/activity"
import type { apiClient } from "@/lib/api/client"
import { copyToClipboard } from "@/lib/clipboard"
import type { Features } from "@/lib/data-table-features"
import { relativeTime } from "@/lib/time"

export type ActivityEvent = InferResponseType<
  typeof apiClient.v1.admin.activity.$get
>["data"]["events"][number]

export const activityColumnConfig: Record<string, ColumnConfig> = {
  action: { extra: 18 },
  actions: { align: "center", width: 12 },
  actor: { extra: 36 },
  select: { width: 12 },
  summary: { extra: 48, flex: true, wrap: true },
  createdAt: { align: "right", extra: 15 },
}

export const activityColumns: ColumnDef<Features, ActivityEvent, unknown>[] = [
  selectColumn((row: ActivityEvent) => row.summary),
  { ...textColumn("actor", "Actor", { className: "font-medium" }), enableSorting: false },
  {
    ...textColumn("action", "Action", { value: (row) => actionLabel(row.action) }),
    enableSorting: false,
  },
  {
    ...textColumn("summary", "Summary", { className: "text-muted-foreground" }),
    enableSorting: false,
  },
  // Time is the only sortable column, because it is the only sort the route offers: a log's one axis is when. Leaving the other headers sortable would have offered three controls that flip the time direction and nothing else.
  // Rows only ever render on the client, so the reader's own locale and clock are safe to read here.
  textColumn("createdAt", "When", {
    className: "text-muted-foreground",
    value: (row) => relativeTime(row.createdAt, new Date()),
  }),
  {
    id: "actions",
    cell: ({ row }) => (
      <DataTableRowActions>
        <DropdownMenuItem
          onClick={() => copyToClipboard(activityJson([row.original]), "Event copied")}
        >
          Copy event
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => copyToClipboard(row.original.actor, "Actor copied")}>
          Copy actor
        </DropdownMenuItem>
      </DataTableRowActions>
    ),
    enableHiding: false,
    enableSorting: false,
  },
]
