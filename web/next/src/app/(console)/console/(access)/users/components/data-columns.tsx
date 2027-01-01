"use client"
"use no memo"

import { refuseBan } from "@packages/auth/access"
import type { ColumnDef } from "@tanstack/react-table"
import type { InferResponseType } from "hono/client"

import { UserRoleSelect } from "@/app/(console)/console/(access)/users/components/user-role-select"
import { useConsoleRole } from "@/components/console/role"
import {
  DataTableColumnHeader,
  DataTableRowActions,
  selectColumn,
  textColumn,
} from "@/components/data-table"
import type { ColumnConfig } from "@/components/data-table"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { apiClient } from "@/lib/api/client"
import { copyToClipboard } from "@/lib/clipboard"
import type { Features } from "@/lib/data-table-features"
import { dayAndTime, relativeTime } from "@/lib/time"

// Row shape inferred from GET /api/v1/admin/users, so the endpoint cannot drift from these columns.
export type ConsoleUser = InferResponseType<
  typeof apiClient.v1.admin.users.$get
>["data"]["users"][number]

// This table's layout, colocated with its columns and keyed by column id. Widthless columns size from their meta.label (the string the header renders); email floors at label + 33 units and grows; status holds `Goes 30 Nov 28, 20:08`, its longest words; select stays left so its box reads as the gap when it inherits growth.
export const usersColumnConfig: Record<string, ColumnConfig> = {
  name: { extra: 30 },
  actions: { align: "center", width: 12 },
  email: { extra: 33, flex: true },
  lastActive: { align: "right", extra: 15 },
  role: { align: "right", extra: 18 },
  select: { width: 12 },
  status: { align: "right", extra: 31 },
  createdAt: { align: "right", extra: 15 },
}

export const usersColumns = (
  onSetStatus: (users: ConsoleUser[], banned: boolean) => void,
): ColumnDef<Features, ConsoleUser, unknown>[] => [
  selectColumn((row) => row.email),
  textColumn("name", "Name", {
    className: "font-medium",
    value: (row) => row.name || row.email,
  }),
  textColumn("email", "Email", { className: "text-muted-foreground" }),
  textColumn("banned", "Status", {
    id: "status",
    value: (row) =>
      row.banned ? "Banned" : row.deleteAt ? `Goes ${dayAndTime(row.deleteAt)}` : "Active",
  }),
  {
    accessorKey: "role",
    // The platform role, not an organization membership role: this one decides console access.
    cell: ({ column, row, table }) => (
      <UserRoleSelect
        column={column}
        email={row.original.email}
        patch={(role) =>
          table.options.meta?.patch((user) =>
            user.id === row.original.id ? { ...user, role } : user,
          )
        }
        refresh={() => table.options.meta?.refresh()}
        role={row.original.role}
        userId={row.original.id}
      />
    ),
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "Role" },
  },
  // Reads the reader's own locale and clock. Safe because rows only ever render on the client (the query has no server prefetch, so SSR emits the spinner and no cells); prefetching rows into the server render would make this a hydration mismatch.
  textColumn("createdAt", "Joined", { value: (row) => relativeTime(row.createdAt, new Date()) }),
  // Never signed in, or signed out, or banned: all three leave no session, and a dash says so rather than inventing a time.
  // "Last active" rather than "Active", because Status renders the word Active in the cell two columns left and one table should not say it twice meaning two different things.
  textColumn("lastActive", "Last active", {
    className: "text-muted-foreground",
    value: (row) => (row.lastActive ? relativeTime(row.lastActive, new Date()) : "-"),
  }),
  {
    id: "actions",
    // Defence in depth: this page is admin-gated, so canWrite is always true here today. Kept so the table stays correct if a lower rung is ever let in, since a control that exists only to refuse invites the attempt.
    cell: ({ row }) => {
      const { canWrite, role: viewerRole, viewerId } = useConsoleRole()
      if (!canWrite) return null
      // The same guard the API asks: an owner's row, and your own, offer no ban rather than one that can only be refused.
      const canBan =
        refuseBan({
          actorRole: viewerRole,
          isSelf: row.original.id === viewerId,
          targetRole: row.original.role,
        }) === null
      return (
        <DataTableRowActions>
          <DropdownMenuItem onClick={() => copyToClipboard(row.original.id, "User ID copied")}>
            Copy user ID
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => copyToClipboard(row.original.email, "Email copied")}>
            Copy email
          </DropdownMenuItem>
          {canBan && (
            <DropdownMenuItem
              variant={row.original.banned ? "default" : "destructive"}
              onClick={() => onSetStatus([row.original], !row.original.banned)}
            >
              {row.original.banned ? "Unban" : "Ban"}
            </DropdownMenuItem>
          )}
        </DataTableRowActions>
      )
    },
    enableHiding: false,
    enableSorting: false,
  },
]
