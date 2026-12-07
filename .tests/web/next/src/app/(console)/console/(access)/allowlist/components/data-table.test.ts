import { expect, test } from "bun:test"

const shell = await Bun.file(
  new URL(
    "../../../../../../../../../../web/next/src/app/(console)/console/(access)/allowlist/components/data-table.tsx",
    import.meta.url,
  ),
).text()

test("the allowlist table imports none of the add-rule dialog's form code", () => {
  for (const mod of ["@/lib/zod", "@tanstack/react-form"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})
