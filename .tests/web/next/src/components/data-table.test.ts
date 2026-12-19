import { describe, expect, test } from "bun:test"

import { keepSelection, selectionKey } from "../../../../../web/next/src/components/data-table"

const read = (path: string) =>
  Bun.file(new URL(`../../../../../web/next/src/${path}`, import.meta.url)).text()

const CONSOLE = "app/(console)/console"
const TABLES = {
  activity: `${CONSOLE}/activity/components`,
  allowlist: `${CONSOLE}/(access)/allowlist/components`,
  users: `${CONSOLE}/(access)/users/components`,
  waitlist: `${CONSOLE}/waitlist/components`,
}

describe("row actions", () => {
  test("every table's actions column renders DataTableRowActions, not its own menu scaffold", async () => {
    for (const [name, dir] of Object.entries(TABLES)) {
      const columns = await read(`${dir}/data-columns.tsx`)
      expect({ name, uses: columns.includes("<DataTableRowActions>") }).toEqual({
        name,
        uses: true,
      })
      for (const scaffold of [
        "DropdownMenuTrigger",
        "DropdownMenuLabel",
        "RiMoreLine",
        "Open menu",
      ])
        expect({ name, found: columns.includes(scaffold), scaffold }).toEqual({
          name,
          found: false,
          scaffold,
        })
    }
  })

  test("DataTableRowActions keeps the one trigger, its screen-reader name and the Actions label", async () => {
    const family = await read("components/data-table.tsx")
    const piece = family.slice(family.indexOf("export const DataTableRowActions"))
    expect(piece).toContain('<Button variant="ghost" size="icon-sm" />')
    expect(piece).toContain('<span className="sr-only">Open menu</span>')
    expect(piece).toContain("<DropdownMenuLabel>Actions</DropdownMenuLabel>")
  })
})

describe("refresh after a write", () => {
  test("no table restates its query key to invalidate it; each calls refresh()", async () => {
    const files = [
      `${TABLES.users}/data-table.tsx`,
      `${TABLES.users}/user-role-select.tsx`,
      `${TABLES.allowlist}/data-table.tsx`,
      `${TABLES.waitlist}/data-table.tsx`,
    ]
    for (const file of files) {
      const source = await read(file)
      expect({ file, invalidates: source.includes("invalidateQueries") }).toEqual({
        file,
        invalidates: false,
      })
      expect({ file, refreshes: /\brefresh\(\)/.test(source) }).toEqual({ file, refreshes: true })
    }
  })

  test("useDataTable returns refresh, invalidating every page of its own key", async () => {
    const family = await read("components/data-table.tsx")
    expect(family).toContain("queryClient.invalidateQueries({ queryKey: [queryKey] })")
  })
})

describe("users table", () => {
  test("passes an empty state that says what the table is for", async () => {
    const source = await read(`${TABLES.users}/data-table.tsx`)
    expect(source).toContain("empty={")
    expect(source).toContain("<EmptyTitle>No accounts yet</EmptyTitle>")
  })

  test("the selection bar puts the destructive Ban last, and Unban is not the bar's ghost Cancel look", async () => {
    const source = await read(`${TABLES.users}/data-table.tsx`)
    const bar = source.slice(source.indexOf("selectionActions={"), source.indexOf("empty={"))
    const order = [...bar.matchAll(/>\s*(Ban|Unban|Set role)\s*</g)].map((match) => match[1])
    expect(order).toEqual(["Set role", "Unban", "Ban"])
    expect(bar).not.toContain('variant="ghost"')
  })

  test("the page description names the default sort, last active", async () => {
    const page = await read(`${CONSOLE}/(access)/users/page.tsx`)
    expect(page).not.toContain("newest first")
    expect(page).toContain("most recently active first")
  })
})

describe("header cells", () => {
  test("the row actions column, which has no title, heads with a plain cell, so the table holds no empty column header", async () => {
    const source = await read("components/data-table.tsx")
    expect(source).toContain('role={header.column.id === "actions" ? "cell" : "columnheader"}')
    expect(source).not.toContain('role="columnheader"')
  })
})

describe("error state", () => {
  test("a failed load shows ErrorState, with the label RouteError uses", async () => {
    const source = await read("components/data-table.tsx")
    expect(source).toContain('from "@/components/common/error-state"')
    expect(source).toContain("<ErrorState")
    expect(source).not.toContain("Retry\n")
  })
})

describe("row selection", () => {
  type Selection = Parameters<typeof keepSelection>[0]
  const picked: Selection["rows"] = { "user-1": true }
  const at = (search: string) => selectionKey({}, search, [{ id: "name", desc: false }])

  test("a selection survives a render whose search, sort and filters are the same", () => {
    const selection = { key: at("ada"), rows: picked }
    expect(keepSelection(selection, at("ada"))).toBe(selection)
  })

  test("a new search, sort or filter clears it", () => {
    const selection = { key: at("ada"), rows: picked }
    expect(keepSelection(selection, at("bo")).rows).toEqual({})
    expect(
      keepSelection(selection, selectionKey({}, "ada", [{ id: "name", desc: true }])).rows,
    ).toEqual({})
    expect(
      keepSelection(
        selection,
        selectionKey({ role: ["admin"] }, "ada", [{ id: "name", desc: false }]),
      ).rows,
    ).toEqual({})
  })

  test("back then forward to the same search leaves it cleared, as the address changed twice", () => {
    let selection: Selection = { key: at("ada"), rows: picked }
    for (const search of ["bo", "ada"]) selection = keepSelection(selection, at(search))
    expect(selection).toEqual({ key: at("ada"), rows: {} })
  })

  test("the table reads its selection in render, with no effect to clear it", async () => {
    const family = await read("components/data-table.tsx")
    expect(family).not.toMatch(/useEffect\(\(\) => \{\s*setRowSelection/)
  })
})
