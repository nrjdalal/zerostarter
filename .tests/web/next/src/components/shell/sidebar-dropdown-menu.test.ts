import { expect, test } from "bun:test"

const WEB = new URL("../../../../../../web/next/src/", import.meta.url)
const read = (path: string) => Bun.file(new URL(path, WEB)).text()

test("a collapsed sidebar names each dropdown and the dashboard's Documentation link on hover", async () => {
  const menu = await read("components/shell/sidebar-dropdown-menu.tsx")
  expect(menu).toContain("tooltip={tooltip}")
  const dashboard = await read("components/dashboard/sidebar.tsx")
  expect(dashboard).toContain('tooltip={activeOrg?.name ?? "Select Organization"}')
  expect(dashboard).toContain('tooltip="Documentation"')
  expect(await read("components/shell/sidebar-user-menu.tsx")).toContain("tooltip={user.name}")
})
