import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { allowlistColumns } from "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-columns"

const TABLE = join(
  import.meta.dir,
  "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-table.tsx",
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
  for (const mod of ["@/lib/zod", "@tanstack/react-form"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})

test("the Add rule button warms the dialog's chunk on intent, never on render", async () => {
  const shell = await Bun.file(TABLE).text()
  expect(shell).toContain(
    `const loadAddRuleDialog = () =>\n  import("@/app/(console)/console/(access)/allowlist/components/add-rule-dialog").then((m) => ({\n    default: m.AddRuleDialog,\n  }))`,
  )
  expect(shell).toContain(`from "@foresightjs/react"`)
  expect(shell).toContain(
    `useForesight<HTMLButtonElement>({\n    name: "add-rule",\n    callback: loadAddRuleDialog,\n  })`,
  )
  expect(shell).toContain("ref={warmAddRule}")
  expect(shell).not.toContain("loadAddRuleDialog()")
})

test("the dialog opens through its own lazy import when the warm never ran", async () => {
  const shell = await Bun.file(TABLE).text()
  expect(shell).toContain("lazy(withChunkReload(loadAddRuleDialog))")
  expect(shell).toContain("<Suspense>")
  expect(shell).toContain("{addLoaded && (")
})
