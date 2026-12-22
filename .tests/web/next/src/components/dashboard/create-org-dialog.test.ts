import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(
  fromRoot("web/next/src/components/dashboard/create-org-dialog.tsx"),
).text()

test("the dialog awaits onCreated inside its try, so the switcher keeps loading until the refetch settles", () => {
  expect(source).toContain("onCreated: (organizationId: string) => Promise<unknown>")
  const submit = source.slice(
    source.indexOf("setOrgTransitioning(true)"),
    source.indexOf("setOrgTransitioning(false)"),
  )
  expect(submit).toContain("await onCreated(result.data.id)\n        }\n      } finally {")
})
