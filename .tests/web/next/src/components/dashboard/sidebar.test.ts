import { expect, test } from "bun:test"

const shell = await Bun.file(
  new URL("../../../../../../web/next/src/components/dashboard/sidebar.tsx", import.meta.url),
).text()

test("the sidebar imports none of the create-organization dialog's form code", () => {
  for (const mod of ["@/components/ui/dialog", "@/lib/zod", "@tanstack/react-form"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})
