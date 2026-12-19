import { expect, test } from "bun:test"

import { join } from "pathe"

const source = await Bun.file(
  join(import.meta.dir, "../../../../../../web/next/src/app/(protected)/layout.tsx"),
).text()

test("the dashboard header renders the org switcher only while features.organizations is on", () => {
  expect(source).toContain('import { features } from "@packages/config/site"')
  expect(source).toContain("header={features.organizations ? <OrgSwitcher /> : undefined}")
})
