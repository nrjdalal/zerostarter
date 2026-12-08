import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { allowlistColumns } from "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-columns"

const TABLE = join(
  import.meta.dir,
  "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-table.tsx",
)

// SORT_FIELDS is private to the table's module, so its keys come from the source.
const sortFieldKeys = async () => {
  const source = await Bun.file(TABLE).text()
  const block = source.match(/const SORT_FIELDS = \{([^}]*)\}/)?.[1] ?? ""
  return [...block.matchAll(/^\s*(\w+):/gm)].map((match) => match[1])
}

describe("allowlist table sorting", () => {
  test("every sortable column's id has its own sort field, so no header falls back to createdAt", async () => {
    const keys = await sortFieldKeys()
    const sortable = allowlistColumns(() => {})
      .filter((column) => column.enableSorting !== false)
      .map((column) => column.id ?? ("accessorKey" in column ? String(column.accessorKey) : ""))
      .filter((id) => id !== "select")
    expect(sortable).toContain("rule")
    expect(sortable.filter((id) => !keys.includes(id))).toEqual([])
  })
})
