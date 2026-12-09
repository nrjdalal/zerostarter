import { describe, expect, test } from "bun:test"

import { allowlistColumns } from "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-columns-allowlist"

const shell = await Bun.file(
  new URL(
    "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-table-allowlist.tsx",
    import.meta.url,
  ),
).text()

test("the allowlist table imports none of the add-rule dialog's form code", () => {
  for (const mod of ["@tanstack/react-form", "zod"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})

test("the Add rule button warms the dialog's chunk on intent, never on render", () => {
  expect(shell).toContain(
    `const loadDialogAddRule = () =>\n  import("@/app/(console)/console/(access)/allowlist/components/dialog-add-rule")`,
  )
  expect(shell).toContain(`from "@foresightjs/react"`)
  expect(shell).toContain(
    `useForesight<HTMLButtonElement>({\n    name: "add-rule",\n    callback: loadDialogAddRule,\n  })`,
  )
  expect(shell).toContain("ref={warmAddRule}")
  expect(shell).not.toContain("loadDialogAddRule()")
})

test("the dialog opens through its own lazy import when the warm never ran", () => {
  expect(shell).toContain("const DialogAddRule = lazy(loadDialogAddRule)")
  expect(shell).toContain("<Suspense>")
  expect(shell).not.toContain("React.")
  expect(shell).toContain("{addLoaded && (")
})

const sortFieldKeys = () => {
  const block = shell.match(/const SORT_FIELDS = \{([^}]*)\}/)?.[1] ?? ""
  return [...block.matchAll(/^\s*(\w+):/gm)].map((match) => match[1])
}

describe("allowlist table sorting", () => {
  test("every sortable column's id has its own sort field, so no header falls back to createdAt", () => {
    const keys = sortFieldKeys()
    const sortable = allowlistColumns(() => {})
      .filter((column) => column.enableSorting !== false)
      .map((column) => column.id ?? ("accessorKey" in column ? String(column.accessorKey) : ""))
    expect(sortable).toContain("rule")
    expect(sortable.filter((id) => !keys.includes(id))).toEqual([])
  })
})
