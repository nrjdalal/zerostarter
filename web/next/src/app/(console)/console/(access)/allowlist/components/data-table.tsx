"use client"
"use no memo"

import { useForesight } from "@foresightjs/react"
import { ALLOWLIST_KINDS } from "@packages/auth/access"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { InferRequestType } from "hono/client"
import { lazy, Suspense, useDeferredValue, useMemo, useRef, useState } from "react"

import {
  allowlistColumnConfig,
  allowlistColumns,
} from "@/app/(console)/console/(access)/allowlist/components/data-columns"
import type { AllowlistRuleRow } from "@/app/(console)/console/(access)/allowlist/components/data-columns"
import { ConfirmDialog } from "@/components/common/confirm-dialog"
import { useConsoleRole } from "@/components/console/role"
import {
  DataTable,
  DataTableFacetedFilter,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table"
import type { DataTablePage, DataTablePageInput } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { runBatched, toastBulk } from "@/lib/api/bulk"
import { apiClient, unwrap } from "@/lib/api/client"
import { acceptedFacet, facetOptions, resolveSort } from "@/lib/data-table-layout"

const DEFAULT_SORT = { id: "createdAt", desc: true }
const DEFAULT_SORTING = [DEFAULT_SORT]

// Column ids mapped to the endpoint's sort whitelist; satisfies makes a server-side rename a compile error here.
type AllowlistSort = NonNullable<
  InferRequestType<typeof apiClient.v1.admin.allowlist.$get>["query"]["sort"]
>
const SORT_FIELDS = {
  actor: "actor",
  kind: "kind",
  rule: "value",
  createdAt: "createdAt",
} as const satisfies Record<string, AllowlistSort>
// Derived from the shared list rather than restated, the same argument the users table makes for its role facet.
const KIND_OPTIONS = facetOptions(ALLOWLIST_KINDS)
// Mirrors the endpoint's q cap so a hand-written URL cannot 400 the table.
const Q_MAX = MAX_EMAIL_LENGTH

const loadAddRuleDialog = () =>
  import("@/app/(console)/console/(access)/allowlist/components/add-rule-dialog")
const AddRuleDialog = lazy(loadAddRuleDialog)

const fetchRules = async ({
  filters,
  page,
  perPage,
  search,
  sorting,
}: DataTablePageInput): Promise<DataTablePage<AllowlistRuleRow>> => {
  const kinds = acceptedFacet(filters.kind, ALLOWLIST_KINDS)
  const sort = sorting.length ? sorting[0] : DEFAULT_SORT
  const sortId = resolveSort(SORT_FIELDS, sort.id, "createdAt")
  const { data, error } = await unwrap(
    apiClient.v1.admin.allowlist.$get({
      query: {
        dir: sort.desc ? "desc" : "asc",
        kind: kinds.length ? kinds.join(",") : undefined,
        page: `${page}`,
        perPage: `${perPage}`,
        q: search ? search.slice(0, Q_MAX) : undefined,
        sort: sortId,
      },
    }),
  )
  if (error) throw new Error(error.message)
  return { hasNextPage: data.hasNextPage, page: data.page, rows: data.rules, total: data.total }
}

// The rules granting console access. The whole Access group is admin and above, on the page, in the nav and on every route behind it, so canWrite is true for anyone who can see this table; the affordances still ask, because a control that exists only to refuse invites the attempt.
export const AllowlistDataTable = () => {
  const { canWrite } = useConsoleRole()
  const queryClient = useQueryClient()
  const [addOpen, setAddOpen] = useState<boolean>()
  const addLoaded = useDeferredValue(addOpen !== undefined)
  const { elementRef: warmAddRule } = useForesight<HTMLButtonElement>({
    name: "add-rule",
    callback: loadAddRuleDialog,
  })
  const [pendingDelete, setPendingDelete] = useState<{
    fromSelection: boolean
    rules: AllowlistRuleRow[]
  } | null>(null)

  const columns = useMemo(
    () => allowlistColumns((rule) => setPendingDelete({ fromSelection: false, rules: [rule] })),
    [],
  )
  const { selected, table, tableProps } = useDataTable({
    columnConfig: allowlistColumnConfig,
    columns,
    defaultSorting: DEFAULT_SORTING,
    enableRowSelection: true,
    fetchPage: fetchRules,
    filterIds: ["kind"],
    getRowId: (row) => row.id,
    queryKey: "console-allowlist",
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["console-allowlist"] })

  // One request for the selection, and the reply carries a line per rule, so a rule that was already gone is reported as itself rather than failing the whole removal.
  const remove = useMutation({
    mutationFn: async ({ rules }: { fromSelection: boolean; rules: AllowlistRuleRow[] }) =>
      runBatched(
        rules.map((rule) => rule.id),
        (ids) => unwrap(apiClient.v1.admin.allowlist.$delete({ json: { ids } })),
      ),
    onSuccess: (outcome, { fromSelection }) => {
      setPendingDelete(null)
      // Only what the selection bar started clears the selection: a row-menu removal has nothing to do with the rows someone has staged for a batch.
      if (fromSelection) table.resetRowSelection()
      toastBulk(outcome, "removed", "Rule removed")
      refresh()
    },
  })

  const lastDelete = useRef(pendingDelete)
  if (pendingDelete) lastDelete.current = pendingDelete
  const shownDelete = pendingDelete ?? lastDelete.current

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <DataTableToolbar
        actions={
          canWrite ? (
            <Button
              ref={warmAddRule}
              aria-expanded={addLoaded && addOpen}
              aria-haspopup="dialog"
              onClick={() => setAddOpen(true)}
            >
              Add rule
            </Button>
          ) : undefined
        }
        table={table}
        searchMaxLength={Q_MAX}
        searchPlaceholder="Search rules..."
      >
        <DataTableFacetedFilter
          column={table.getColumn("kind")}
          options={KIND_OPTIONS}
          title="Kind"
        />
      </DataTableToolbar>
      <DataTable
        {...tableProps}
        aria-label="Allowlist"
        selectionActions={
          canWrite ? (
            <Button
              variant="destructive"
              onClick={() => setPendingDelete({ fromSelection: true, rules: selected })}
            >
              Remove
            </Button>
          ) : undefined
        }
        empty={
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No rules yet</EmptyTitle>
              <EmptyDescription>
                Nobody reaches the console from a rule. Add one to give a domain or an address
                member access.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      />
      <ConfirmDialog
        action="Remove"
        variant="destructive"
        open={pendingDelete !== null}
        pending={remove.isPending}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete)}
        title={
          shownDelete && shownDelete.rules.length === 1
            ? `Remove ${shownDelete.rules[0].value}?`
            : `Remove ${shownDelete ? shownDelete.rules.length : 0} rules?`
        }
        description="Anyone already promoted keeps their role; removing a rule only stops future grants. Demote them from the Users table if that is what you want."
      />
      <Suspense>
        {addLoaded && (
          <AddRuleDialog onAdded={refresh} open={addOpen ?? false} setOpen={setAddOpen} />
        )}
      </Suspense>
    </div>
  )
}
