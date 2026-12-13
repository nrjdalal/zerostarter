import { expect, test } from "bun:test"

import { join } from "pathe"

const source = await Bun.file(
  join(import.meta.dir, "../../../../../../web/next/src/lib/auth/dashboard.ts"),
).text()

test("the dashboard restores the last active org only while features.organizations is on, so a flag-off load calls no route that 404s", () => {
  expect(source).toContain('import { features } from "@packages/config/site"')
  expect(source).toContain("if (features.organizations && !session.session.activeOrganizationId)")
})
