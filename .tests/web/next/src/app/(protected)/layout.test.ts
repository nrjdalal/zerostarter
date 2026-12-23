import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/app/(protected)/layout.tsx")).text()

test("the dashboard header renders the org switcher only while features.organizations is on", () => {
  expect(source).toContain('import { features } from "@packages/config/site"')
  expect(source).toContain("header={features.organizations ? <OrgSwitcher /> : undefined}")
})

test("the gate reads the session under a Suspense that draws the loading screen, never the shell", () => {
  const layout = source.slice(source.indexOf("const Layout = "), source.indexOf("const Gate = "))
  expect(layout).toContain("<Suspense fallback={<LoadingScreen />}>")
  expect(layout).not.toContain("assertDashboardAccess")
  expect(layout).not.toContain("SidebarShell")
})
