import { afterAll, describe, expect, setSystemTime, test } from "bun:test"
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
// WHY: the table imports the ESM builds, and a context lives per build, so its providers come from the same ones.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { NuqsTestingAdapter } = await import(
  Bun.resolveSync("nuqs/adapters/testing", fromRoot("web/next"))
)
const { DataTable, features, keepSelection, selectionKey, textColumn, useDataTable } =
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
  test("no table restates its query key to invalidate it; each hands refresh on", async () => {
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
      expect({ file, refreshes: /\bonDone: refresh\b|\brefresh\(\)/.test(source) }).toEqual({
        file,
        refreshes: true,
      })
    }
  })

  test("useDataTable returns refresh, invalidating every page of its own key", async () => {
    const family = await read("components/data-table.tsx")
    expect(family).toContain("queryClient.invalidateQueries({ queryKey: [queryKey] })")
  })
})

describe("empty state", () => {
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

describe("users table", () => {
  test("passes an empty state that says what the table is for", async () => {
    const source = await read(`${TABLES.users}/data-table.tsx`)
    expect(source).toContain('title: "No accounts yet"')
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
  })
})

describe("error state", () => {
  test("a failed load shows ErrorState, with the label RouteError uses", async () => {
    const source = await read("components/data-table.tsx")
    expect(source).toContain('from "@/components/common/error-state"')
    expect(source).toContain("<ErrorState")
    expect(source).toContain("errorMessage: query.error ? errorText(query.error) : undefined")
    expect(source).not.toContain("Retry\n")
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

  test("the table reads its selection in render, with no effect to clear it", async () => {
    const family = await read("components/data-table.tsx")
    expect(family).not.toMatch(/useEffect\(\(\) => \{\s*setRowSelection/)
  })
})

describe("how often a table asks for its rows", () => {
  const columns = [textColumn<{ id: string }, "id">("id", "ID")]

  const open = async (rows: number, batchSize?: number) => {
    const client = new QueryClient()
    let calls = 0
    let latest: ReturnType<typeof useDataTable<{ id: string }>>
    const Table = () => {
      latest = useDataTable<{ id: string }>({
        batchSize,
        columns,
        fetchPage: async ({ page, perPage }) => {
          calls += 1
          const start = (page - 1) * perPage
          return {
            hasNextPage: page * perPage < rows,
            page,
            rows: Array.from({ length: Math.min(perPage, rows - start) }, (_, index) => ({
              id: String(start + index),
            })),
            total: rows,
          }
        },
        getRowId: (row) => row.id,
        queryKey: "people",
      })
      return null
    }
    const show = async () => {
      const root = createRoot(document.createElement("div"))
      const provided = createElement(QueryClientProvider, { client }, createElement(Table))
      root.render(createElement(NuqsTestingAdapter, null, provided))
      await Bun.sleep(20)
      return root
    }
    const callsOf = async (act: () => unknown) => {
      calls = 0
      await act()
      await Bun.sleep(20)
      return calls
    }
    const root = await show()
    while (latest!.tableProps.hasMore) await callsOf(latest!.tableProps.onLoadMore)
    return {
      callsOf,
      ids: () => latest.table.getRowModel().rows.map((row) => row.id),
      refresh: () => latest.refresh(),
      root,
      show,
    }
  }

  test("a return to the tab within 30 seconds asks for nothing, and a later one for each batch", async () => {
    const { callsOf, root } = await open(250, 25)
    const back = () => window.dispatchEvent(new Event("visibilitychange"))
    const opened = Date.now()
    try {
      setSystemTime(opened + 29_000)
      expect(await callsOf(back)).toBe(0)
      setSystemTime(opened + 31_000)
      expect(await callsOf(back)).toBe(10)
    } finally {
      setSystemTime()
      root.unmount()
    }
  })

  test("a page opened again asks at once, so it shows no old rows", async () => {
    const { callsOf, root, show } = await open(250, 25)
    root.unmount()
    let again = root
    expect(await callsOf(async () => (again = await show()))).toBe(10)
    again.unmount()
  })

  test("after a change, 250 loaded rows come back in 5 requests, each row once", async () => {
    const { callsOf, ids, refresh, root } = await open(250)
    expect(await callsOf(refresh)).toBe(5)
    expect(ids()).toEqual(Array.from({ length: 250 }, (_, index) => String(index)))
    root.unmount()
  })
})
