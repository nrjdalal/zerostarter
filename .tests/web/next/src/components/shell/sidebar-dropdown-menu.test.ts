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

test("the sidebar dropdown unmounts its popup at once on a link item press, so a page kept hidden after the click cannot replay the close on return", async () => {
  const source = await read("components/shell/sidebar-dropdown-menu.tsx")
  const root = source.slice(source.indexOf("<DropdownMenu"), source.indexOf("<DropdownMenuTrigger"))
  expect(root).toContain("actionsRef={actionsRef}")
  expect(root).toContain('"item-press"')
  expect(root).toContain('.closest("a")')
  expect(root).toContain("actionsRef.current?.unmount()")
  expect(source).not.toContain("useEffect")
})
