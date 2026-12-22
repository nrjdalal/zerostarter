"use client"
"use no memo"

import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import type { InferRequestType } from "hono/client"
import { useMemo } from "react"

import {
  waitlistColumnConfig,
  waitlistColumns,
} from "@/app/(console)/console/waitlist/components/data-columns"
import type { WaitlistSignup } from "@/app/(console)/console/waitlist/components/data-columns"
import { ConfirmDialog } from "@/components/common/confirm-dialog"
import { useConsoleRole } from "@/components/console/role"
import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import { useBulkAction } from "@/lib/api/bulk"
import { apiClient, unwrap } from "@/lib/api/client"
import { copyToClipboard } from "@/lib/clipboard"
import { createListFetcher } from "@/lib/data-table-layout"
import { waitlistEmails } from "@/lib/waitlist"

const DEFAULT_SORT = { id: "createdAt", desc: true }
const DEFAULT_SORTING = [DEFAULT_SORT]

// Column ids mapped to the endpoint's sort whitelist; satisfies makes a server-side rename a compile error here.
type WaitlistSort = NonNullable<
  InferRequestType<typeof apiClient.v1.admin.waitlist.$get>["query"]["sort"]
>
const SORT_FIELDS = {
  email: "email",
  createdAt: "createdAt",
} as const satisfies Record<string, WaitlistSort>

const fetchSignups = createListFetcher({
  defaultSort: DEFAULT_SORT,
  load: (query) => unwrap(apiClient.v1.admin.waitlist.$get({ query })),
  rows: (data) => data.signups,
  sortFields: SORT_FIELDS,
})

// Who has asked to be told. The whole page is admin and above, so canWrite is true for anyone who can see this table; the affordances still ask, because a control that exists only to refuse invites the attempt.
export const WaitlistDataTable = () => {
  const { canWrite } = useConsoleRole()

  const columns = useMemo(
    () =>
      waitlistColumns((signup) => remove.ask([signup], { arg: undefined, fromSelection: false })),
    [],
  )
  const { refresh, selected, table, tableProps } = useDataTable({
    columnConfig: waitlistColumnConfig,
    columns,
    defaultSorting: DEFAULT_SORTING,
    enableRowSelection: true,
    fetchPage: fetchSignups,
    getRowId: (row) => row.id,
    queryKey: "console-waitlist",
  })

  const remove = useBulkAction<WaitlistSignup>({
    // WHY: the rows are one from the menu or the selection, which only renders with something in it, so there is always a first.
    message: (signups) => ({ singular: `Removed ${signups[0].email}`, verb: "removed" }),
    onDone: refresh,
    run: (ids) => unwrap(apiClient.v1.admin.waitlist.$delete({ json: { ids } })),
    table,
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <DataTableToolbar
        table={table}
        searchMaxLength={MAX_EMAIL_LENGTH}
        searchPlaceholder="Search signups..."
      />
      <DataTable
        {...tableProps}
        aria-label="Signups"
        selectionActions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                copyToClipboard(
                  waitlistEmails(selected),
                  selected.length === 1 ? "Email copied" : `${selected.length} emails copied`,
                )
                table.resetRowSelection()
              }}
            >
              Copy
            </Button>
            {canWrite ? (
              <Button
                variant="destructive"
                onClick={() => remove.ask(selected, { arg: undefined, fromSelection: true })}
              >
                Remove
              </Button>
            ) : undefined}
          </>
        }
        empty={{
          title: "Nobody yet",
          description: "Signups from the public waitlist form land here, newest first.",
        }}
      />
      <ConfirmDialog
        action="Remove"
        variant="destructive"
        {...remove.dialog}
        title={
          remove.pending && remove.pending.rows.length === 1
            ? `Remove ${remove.pending.rows[0].email}?`
            : `Remove ${remove.pending ? remove.pending.rows.length : 0} signups?`
        }
        description="The address is deleted. They can sign up again, and the removal is recorded in Activity."
      />
    </div>
  )
}
