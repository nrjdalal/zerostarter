import { afterAll, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))
const { flexRender, useTable } = await import(web.resolve("@tanstack/react-table"))
const { DataTable, features, keepSelection, selectionKey, textColumn } =
  await import("../../../../../web/next/src/components/data-table")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const read = (path: string) => Bun.file(fromRoot(`web/next/src/${path}`)).text()

const CONSOLE = "app/(console)/console"
const TABLES = {
  activity: `${CONSOLE}/activity/components`,
  allowlist: `${CONSOLE}/(access)/allowlist/components`,
  users: `${CONSOLE}/(access)/users/components`,
  waitlist: `${CONSOLE}/waitlist/components`,
}

describe("row actions", () => {
  test("each table's rows have their menu", async () => {
    for (const dir of Object.values(TABLES))
      expect(await read(`${dir}/data-columns.tsx`)).toContain("<DataTableRowActions>")
  })

  test("DataTableRowActions keeps the one trigger, its screen-reader name and the Actions label", async () => {
    const family = await read("components/data-table.tsx")
    const piece = family.slice(family.indexOf("export const DataTableRowActions"))
    expect(piece).toContain('<Button variant="ghost" size="icon-sm" />')
    expect(piece).toContain('<span className="sr-only">Open menu</span>')
    expect(piece).toContain("<DropdownMenuLabel>Actions</DropdownMenuLabel>")
  })
})

describe("selection bar", () => {
  test("a selection of users offers Set role, Unban and Ban", async () => {
    const source = await read(`${TABLES.users}/data-table.tsx`)
    const bar = source.slice(source.indexOf("selectionActions={"), source.indexOf("empty={"))
    const actions = [...bar.matchAll(/>\s*(Ban|Unban|Set role)\s*</g)].map((match) => match[1])
    expect(actions).toEqual(["Set role", "Unban", "Ban"])
  })
})

describe("error state", () => {
  test("a failed load shows ErrorState, which offers Try again", async () => {
    expect(await read("components/data-table.tsx")).toMatch(/<ErrorState\s[^>]*onRetry=/)
  })
})

describe("refresh after a write", () => {
  test("no table restates its query key to invalidate it; each hands refresh or drop on", async () => {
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
      expect({ file, refreshes: /\bonDone: drop\b|\brefresh\(\)/.test(source) }).toEqual({
        file,
        refreshes: true,
      })
    }
  })

  test("a ban and a role change are written into the rows of the people they reached", async () => {
    const table = await read(`${TABLES.users}/data-table.tsx`)
    for (const field of ["banned", "role"]) {
      expect(table).toContain(`patch((row) => (ids.includes(row.id) ? { ...row, ${field} } : row))`)
    }
    expect(await read(`${TABLES.users}/user-role-select.tsx`)).toContain("patch(changed)")
    expect(await read(`${TABLES.users}/data-columns.tsx`)).toContain(
      "user.id === row.original.id ? { ...user, role } : user",
    )
  })

  test("useDataTable returns refresh, invalidating every page of its own key", async () => {
    const family = await read("components/data-table.tsx")
    expect(family).toContain("queryClient.invalidateQueries({ queryKey: [queryKey] })")
  })
})

describe("empty state", () => {
  test("the users table passes its empty state", async () => {
    expect(await read(`${TABLES.users}/data-table.tsx`)).toMatch(/empty=\{\{\s*title: "/)
  })

  test("a table with no rows shows its empty's title and description", () => {
    const Rules = () =>
      createElement(DataTable, {
        "aria-label": "Rules",
        empty: { title: "No rules yet", description: "Add one to give a domain access." },
        table: useTable({ columns: [], data: [], features }),
      })
    const container = document.createElement("div")
    const root = createRoot(container)
    flushSync(() => root.render(createElement(Rules)))
    expect(container.textContent).toContain("No rules yet")
    expect(container.textContent).toContain("Add one to give a domain access.")
    flushSync(() => root.unmount())
  })
})

describe("header cells", () => {
  test("the row actions column, which has no title, heads with a plain cell, so the table holds no empty column header", async () => {
    const source = await read("components/data-table.tsx")
    expect(source).toContain('role={header.column.id === "actions" ? "cell" : "columnheader"}')
  })
})

describe("textColumn", () => {
  type Row = { banned: boolean; email: string }
  type Column = ReturnType<typeof textColumn<Row, keyof Row>>
  const row: Row = { banned: true, email: "ada@example.com" }

  const render = (column: Column) => {
    const Probe = () => {
      const table = useTable({ columns: [column], data: [row], features })
      const header = table.getHeaderGroups()[0].headers[0]
      const cell = table.getRowModel().rows[0].getAllCells()[0]
      return createElement(
        "div",
        null,
        createElement("p", null, flexRender(header.column.columnDef.header, header.getContext())),
        createElement("p", null, flexRender(cell.column.columnDef.cell, cell.getContext())),
      )
    }
    return renderToStaticMarkup(createElement(Probe))
  }

  test("renders the label as the header and the row's field as a text cell", () => {
    const column: Column = textColumn("email", "Email", { className: "font-medium" })
    const html = render(column)
    expect(html).toContain('aria-label="Sort by Email"')
    expect(html).toContain('<span class="min-w-0 truncate font-medium"')
    expect(html).toContain(">ada@example.com</span>")
  })

  test("takes its own id and renders value in place of the field", () => {
    const column: Column = textColumn("banned", "Status", {
      id: "status",
      value: (user) => (user.banned ? "Banned" : "Active"),
    })
    expect(column.id).toBe("status")
    expect(render(column)).toContain(">Banned</span>")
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
})
