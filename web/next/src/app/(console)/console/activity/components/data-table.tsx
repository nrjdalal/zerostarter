"use client"
"use no memo"

import { ACTIVITY_ACTIONS } from "@packages/config/console"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"

import {
  activityColumnConfig,
  activityColumns,
} from "@/app/(console)/console/activity/components/data-columns"
import type { ActivityEvent } from "@/app/(console)/console/activity/components/data-columns"
import {
  DataTable,
  DataTableFacetedFilter,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table"
import type { DataTablePage, DataTablePageInput } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { actionOptions, activityJson } from "@/lib/activity"
import { apiClient, unwrap } from "@/lib/api/client"
import { copyToClipboard } from "@/lib/clipboard"
import { acceptedFacet } from "@/lib/data-table-layout"

// Newest first, and the only order the log is read in.
const DEFAULT_SORT = { desc: true, id: "createdAt" }
const DEFAULT_SORTING = [DEFAULT_SORT]
const Q_MAX = MAX_EMAIL_LENGTH

const fetchActivity = async ({
  filters,
  page,
  perPage,
  search,
  sorting,
}: DataTablePageInput): Promise<DataTablePage<ActivityEvent>> => {
  const actions = acceptedFacet(filters.action, ACTIVITY_ACTIONS)
  const sort = sorting.length ? sorting[0] : DEFAULT_SORT
  const { data, error } = await unwrap(
    apiClient.v1.admin.activity.$get({
      query: {
        action: actions.length ? actions.join(",") : undefined,
        dir: sort.desc ? "desc" : "asc",
        page: `${page}`,
        perPage: `${perPage}`,
        q: search ? search.slice(0, Q_MAX) : undefined,
      },
    }),
  )
  if (error) throw new Error(error.message)
  return { hasNextPage: data.hasNextPage, page: data.page, rows: data.events, total: data.total }
}

// Server-driven activity list: search and the action filter resolve on the API, batches stream in on scroll.
export const ActivityDataTable = () => {
  const { selected, table, tableProps } = useDataTable({
    columnConfig: activityColumnConfig,
    columns: activityColumns,
    defaultSorting: DEFAULT_SORTING,
    enableRowSelection: true,
    fetchPage: fetchActivity,
    filterIds: ["action"],
    getRowId: (row) => row.id,
    queryKey: "console-activity",
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <DataTableToolbar
        table={table}
        searchMaxLength={Q_MAX}
        searchPlaceholder="Search activity..."
      >
        <DataTableFacetedFilter
          column={table.getColumn("action")}
          options={actionOptions}
          title="Action"
        />
      </DataTableToolbar>
      <DataTable
        {...tableProps}
        aria-label="Activity"
        selectionActions={
          <Button
            variant="outline"
            onClick={() => {
              copyToClipboard(
                activityJson(selected),
                selected.length === 1 ? "Event copied" : `${selected.length} events copied`,
              )
              table.resetRowSelection()
            }}
          >
            Copy
          </Button>
        }
        empty={
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nothing yet</EmptyTitle>
              <EmptyDescription>
                Changing a role, banning an account, editing the allowlist or removing a signup
                records a line here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      />
    </div>
  )
}
