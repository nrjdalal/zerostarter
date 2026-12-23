import { expect, test } from "bun:test"

import { join } from "pathe"

import { ACCESS_ROLE } from "../../../../../packages/auth/src/access"
import { routes } from "../../../../../web/next/src/lib/routes"
import { scan } from "../../../../glob"
import { fromRoot } from "../../../../root"

const app = fromRoot("web/next/src/app")

const gates: Record<string, string> = {
  [ACCESS_ROLE]: "assertConsoleAccess(ACCESS_ROLE)",
  member: "assertConsoleAccess()",
  user: "assertDashboardAccess()",
}

const pages = new Map<string, string>()
for await (const file of scan("**/page.tsx", app)) {
  const segments = file.split("/").slice(0, -1)
  pages.set(`/${segments.filter((s) => !/^\(.+\)$|^\[\[\.\.\..+\]\]$/.test(s)).join("/")}`, file)
}

test("every route's page awaits its rung's gate and 404s when its feature is off", async () => {
  const offenders: string[] = []
  for (const { feature, path, role } of routes) {
    const file = pages.get(path)
    if (!file) continue
    const source = await Bun.file(join(app, file)).text()
    if (!source.includes(`await ${gates[role]}`)) offenders.push(`${path}: ${role} gate`)
    if (
      feature &&
      !source.includes(`if (!features.${feature}) notFound()`) &&
      !source.includes(".getPageOr404(")
    )
      offenders.push(`${path}: ${feature} flag`)
  }
  expect(offenders).toEqual([])
})
