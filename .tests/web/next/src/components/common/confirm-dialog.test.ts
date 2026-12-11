import { expect, test } from "bun:test"

import { join } from "pathe"

const src = join(import.meta.dir, "../../../../../../web/next/src")

test("ConfirmDialog keeps its last labels while it closes, so no caller holds them in a ref", async () => {
  const dialog = await Bun.file(join(src, "components/common/confirm-dialog.tsx")).text()
  expect(dialog).toMatch(/if \(open\) shown\.current = /)
  for (const label of ["title", "description", "action", "variant"])
    expect(dialog).toContain(`labels.${label}`)
  for (const table of [
    "app/(console)/console/(access)/allowlist/components/data-table.tsx",
    "app/(console)/console/(access)/users/components/data-table.tsx",
    "app/(console)/console/waitlist/components/data-table.tsx",
  ])
    expect(await Bun.file(join(src, table)).text()).not.toContain("useRef(pending")
})
