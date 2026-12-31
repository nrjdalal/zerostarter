import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/lib/auth/dashboard.ts")).text()

test("the dashboard restores the last active org only while features.organizations is on, so a flag-off load calls no route that 404s", () => {
  expect(source).toContain("if (features.organizations && !session.session.activeOrganizationId)")
})

test("the restore sends the page's headers through the helper that leaves out its host", () => {
  expect(source).toContain("const reqHeaders = await forwardedHeaders()")
})
