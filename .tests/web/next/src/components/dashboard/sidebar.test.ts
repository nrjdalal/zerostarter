import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/components/dashboard/sidebar.tsx")).text()

test("the sidebar imports none of the create-organization dialog's form code", () => {
  for (const mod of [
    "@/components/ui/dialog",
    "@/components/form/form",
    "@/lib/zod",
    "@tanstack/react-form",
  ])
    expect(source.includes(`from "${mod}"`)).toBe(false)
})
