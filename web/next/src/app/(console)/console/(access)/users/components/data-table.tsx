"use client"
"use no memo"

import { CONSOLE_ROLES, grantableRoles, refuseBan } from "@packages/auth/access"
import type { ConsoleRole } from "@packages/auth/access"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import type { InferRequestType } from "hono/client"
import { useMemo } from "react"

import {
  usersColumnConfig,
  usersColumns,
} from "@/app/(console)/console/(access)/users/components/data-columns"
import type { ConsoleUser } from "@/app/(console)/console/(access)/users/components/data-columns"
import { ConfirmDialog } from "@/components/common/confirm-dialog"
import { useConsoleRole } from "@/components/console/role"
import {
  DataTable,
  DataTableFacetedFilter,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useBulkAction } from "@/lib/api/bulk"
import { apiClient, unwrap } from "@/lib/api/client"
import { acceptedFacet, createListFetcher, facetOptions } from "@/lib/data-table-layout"

// Who has been around lately, rather than who signed up lately: the console is usually opened to find someone active.
const DEFAULT_SORT = { id: "lastActive", desc: true }
const DEFAULT_SORTING = [DEFAULT_SORT]

// Derived from the ladder rather than restated, so a new rung shows up in the facet instead of quietly missing from it.
const ROLE_OPTIONS = facetOptions(CONSOLE_ROLES)

// Column ids mapped to the endpoint's sort whitelist (status sorts by the backing banned flag); satisfies makes any server-side rename a compile error here.
type UsersSort = NonNullable<
  InferRequestType<typeof apiClient.v1.admin.users.$get>["query"]["sort"]
>
const SORT_FIELDS = {
  name: "name",
  email: "email",
  lastActive: "lastActive",
  role: "role",
  status: "banned",
  createdAt: "createdAt",
} as const satisfies Record<string, UsersSort>

const fetchUsers = createListFetcher({
  defaultSort: DEFAULT_SORT,
  load: (query, { filters }) => {
    // Drop values the API's enum would reject, so a hand-written ?role=bogus degrades to an unfiltered list (which is what the facet UI shows, since it cannot select an unknown value) instead of 400ing the table into its error state.
    const roles = acceptedFacet(filters.role, CONSOLE_ROLES)
    return unwrap(
      apiClient.v1.admin.users.$get({
        query: { ...query, role: roles.length ? roles.join(",") : undefined },
      }),
    )
  },
  rows: (data) => data.users,
  sortFields: SORT_FIELDS,
})

export const UsersDataTable = () => {
  const { canWrite, role: viewerRole, viewerId } = useConsoleRole()
  const columns = useMemo(
    () => usersColumns((users, banned) => status.ask(users, { arg: banned, fromSelection: false })),
    [],
  )
  const { patch, refresh, selected, table, tableProps } = useDataTable({
    columnConfig: usersColumnConfig,
    columns,
    defaultSorting: DEFAULT_SORTING,
    enableRowSelection: true,
    fetchPage: fetchUsers,
    filterIds: ["role"],
    getRowId: (row) => row.id,
    queryKey: "console-users",
  })

  // Asked per row, like Ban: selecting only your own account or people you do not outrank offers no Set role at all, rather than a menu whose every pick is refused.
  const changeable = selected.filter(
    (row) =>
      grantableRoles({
        actorRole: viewerRole,
        isSelf: row.id === viewerId,
        targetRole: row.role,
      }).length > 0,
  )
  const grantable = [
    ...new Set(
      changeable.flatMap((row) =>
        grantableRoles({
          actorRole: viewerRole,
          isSelf: row.id === viewerId,
          targetRole: row.role,
        }),
      ),
    ),
  ]
  // Ban asks the same guard the API asks, per row, so an admin sees no Ban on an owner or on their own account rather than a button whose only outcome is a refusal.
  const bannable = selected.filter(
    (row) =>
      refuseBan({ actorRole: viewerRole, isSelf: row.id === viewerId, targetRole: row.role }) ===
      null,
  )

  // The guard is per target, so a batch is partly refusable by design: one call for the set, then a count of what changed and what the API turned down. A role change is confirmed here though a single-row one is not, because a mis-picked role in a menu lands on every selected account at once.
  const setRole = useBulkAction<ConsoleUser, ConsoleRole>({
    // WHY: named when it was one account, counted when it was a batch: "1 changed" reads like a report about someone you were looking at by name.
    message: (rows, role) => ({ singular: `Changed ${rows[0].email} to ${role}`, verb: "changed" }),
    onDone: (ids, role) => {
      patch((row) => (ids.includes(row.id) ? { ...row, role } : row))
      void refresh()
    },
    run: (ids, role) => unwrap(apiClient.v1.admin.users.role.$patch({ json: { ids, role } })),
    table,
  })

  const status = useBulkAction<ConsoleUser, boolean>({
    message: (rows, banned) => ({
      singular: `${banned ? "Banned" : "Unbanned"} ${rows[0].email}`,
      verb: banned ? "banned" : "unbanned",
    }),
    onDone: (ids, banned) => {
      patch((row) => (ids.includes(row.id) ? { ...row, banned } : row))
      void refresh()
    },
    run: (ids, banned) => unwrap(apiClient.v1.admin.users.status.$patch({ json: { banned, ids } })),
    table,
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <DataTableToolbar
        table={table}
        searchMaxLength={MAX_EMAIL_LENGTH}
        searchPlaceholder="Search users..."
      >
        <DataTableFacetedFilter
          column={table.getColumn("role")}
          options={ROLE_OPTIONS}
          title="Role"
        />
      </DataTableToolbar>
      <DataTable
        {...tableProps}
        aria-label="Users"
        selectionActions={
          canWrite ? (
            <>
              {changeable.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" />}>
                    Set role
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="center">
                    {grantable.map((role) => (
                      <DropdownMenuItem
                        key={role}
                        className="capitalize"
                        onClick={() => setRole.ask(changeable, { arg: role, fromSelection: true })}
                      >
                        {role}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {bannable.some((row) => row.banned) && (
                <Button
                  variant="outline"
                  onClick={() =>
                    status.ask(
                      bannable.filter((row) => row.banned),
                      { arg: false, fromSelection: true },
                    )
                  }
                >
                  Unban
                </Button>
              )}
              {bannable.some((row) => !row.banned) && (
                <Button
                  variant="destructive"
                  onClick={() =>
                    status.ask(
                      bannable.filter((row) => !row.banned),
                      { arg: true, fromSelection: true },
                    )
                  }
                >
                  Ban
                </Button>
              )}
            </>
          ) : undefined
        }
        empty={{
          title: "No accounts yet",
          description:
            "Everyone who signs up lands here, with their role, status and when they were last active.",
        }}
      />
      <ConfirmDialog
        action={status.pending && status.pending.arg ? "Ban" : "Unban"}
        variant={status.pending && status.pending.arg ? "destructive" : "default"}
        {...status.dialog}
        title={
          <>
            {status.pending && status.pending.arg ? "Ban" : "Unban"}{" "}
            {status.pending && status.pending.rows.length === 1
              ? status.pending.rows[0].email
              : `${status.pending ? status.pending.rows.length : 0} people`}
            ?
          </>
        }
        description={
          <>
            {status.pending && status.pending.arg
              ? "Signed out everywhere, and cannot sign back in until you unban them."
              : "They can sign in again. Their role is unchanged, so this restores exactly the access they had."}
            {status.pending && status.pending.rows.length > 1
              ? " Anyone you do not outrank is left as they are."
              : null}
          </>
        }
      />
      <ConfirmDialog
        action="Set role"
        {...setRole.dialog}
        title={
          <>
            Set {setRole.pending ? setRole.pending.rows.length : 0}{" "}
            {setRole.pending && setRole.pending.rows.length === 1 ? "person" : "people"} to{" "}
            <span className="capitalize">{setRole.pending && setRole.pending.arg}</span>?
          </>
        }
        description="Anyone the console refuses to change, such as you or an account you do not outrank, keeps their current role."
      />
    </div>
  )
}
