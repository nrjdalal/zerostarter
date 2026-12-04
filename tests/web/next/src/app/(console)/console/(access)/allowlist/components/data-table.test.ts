import { expect, test } from "bun:test"

const shell = await Bun.file(
  new URL(
    "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-table.tsx",
    import.meta.url,
  ),
).text()

test("the allowlist table imports none of the add-rule dialog's form code", () => {
  for (const mod of ["@tanstack/react-form", "zod"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})

test("the Add rule button warms the dialog's chunk on intent, never on render", () => {
  expect(shell).toContain(
    `const loadAddRuleDialog = () =>\n  import("@/app/(console)/console/(access)/allowlist/components/add-rule-dialog")`,
  )
  expect(shell).toContain(`from "@foresightjs/react"`)
  expect(shell).toContain(
    `useForesight<HTMLButtonElement>({\n    callback: loadAddRuleDialog,\n    name: "add-rule",\n  })`,
  )
  expect(shell).toContain("ref={warmAddRule}")
  expect(shell).not.toContain("loadAddRuleDialog()")
})

test("the dialog opens through its own lazy import when the warm never ran", () => {
  expect(shell).toContain("React.lazy(loadAddRuleDialog)")
  expect(shell).toContain("<React.Suspense>")
  expect(shell).toContain("{addLoaded && (")
})
