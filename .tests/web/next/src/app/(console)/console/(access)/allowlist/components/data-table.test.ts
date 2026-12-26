import { describe, expect, test } from "bun:test"

import { allowlistColumns } from "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-columns"
import { fromRoot } from "../../../../../../../../../root"

const TABLE = fromRoot(
  "web/next/src/app/(console)/console/(access)/allowlist/components/data-table.tsx",
)

const sortFieldKeysFromSource = async () => {
  const source = await Bun.file(TABLE).text()
  const block = source.match(/const SORT_FIELDS = \{([^}]*)\}/)?.[1] ?? ""
  return [...block.matchAll(/^\s*(\w+):/gm)].map((match) => match[1])
}

describe("allowlist table sorting", () => {
  test("every sortable column's id has its own sort field, so no header falls back to createdAt", async () => {
    const keys = await sortFieldKeysFromSource()
    const sortable = allowlistColumns(() => {})
      .filter((column) => column.enableSorting !== false)
      .map((column) => column.id ?? ("accessorKey" in column ? String(column.accessorKey) : ""))
    expect(sortable).toContain("rule")
    expect(sortable.filter((id) => !keys.includes(id))).toEqual([])
  })
})

test("the allowlist table imports none of the add-rule dialog's form code", async () => {
  const shell = await Bun.file(TABLE).text()
  for (const mod of ["@/components/form/form", "@/lib/zod", "@tanstack/react-form"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})

test("the allowlist has its Add rule button, which opens the dialog", async () => {
  expect(await Bun.file(TABLE).text()).toMatch(
    /<Button\s[\s\S]*?openLazy\(loadAddRuleDialog, setAddDialog, setAddOpen\)/,
  )
})
