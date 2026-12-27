import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

// WHY: the table imports the ESM builds, and the context lives per build, so the providers come from the same ones.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { NuqsTestingAdapter } = await import(
  Bun.resolveSync("nuqs/adapters/testing", fromRoot("web/next"))
)
const { Activity, createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { DataTable, DataTableToolbar, textColumn, useDataTable } =
  await import("../../../../../web/next/src/components/data-table")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

type Row = { id: string; name: string }

const settle = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms))

const mount = async (address = "") => {
  const asked: string[] = []
  const fetchPage = async (input: {
    filters: Record<string, string[]>
    search: string
    sorting: { id: string; desc: boolean }[]
  }) => {
    const view = [...input.sorting.map((sort) => sort.id), ...Object.keys(input.filters)]
    asked.push([input.search, ...view].join(" by "))
    return { hasNextPage: false, page: 1, rows: [{ id: "1", name: "Ada" }], total: 1 }
  }
  const columns = [textColumn<Row, "name">("name", "Name")]
  let data!: ReturnType<typeof useDataTable<Row>>
  const Rows = () => {
    data = useDataTable<Row>({
      columns,
      enableRowSelection: true,
      fetchPage,
      filterIds: ["name"],
      getRowId: (row) => row.id,
      queryKey: "rows",
    })
    return [
      createElement(DataTableToolbar, { key: "toolbar", table: data.table }),
      createElement(DataTable, { ...data.tableProps, "aria-label": "Rows", key: "table" }),
    ]
  }
  const container = document.createElement("div")
  const root = createRoot(container)
  const client = new QueryClient()
  const open = (searchParams: string, mode = "visible") =>
    flushSync(() =>
      root.render(
        createElement(
          QueryClientProvider,
          { client },
          createElement(
            NuqsTestingAdapter,
            { hasMemory: true, searchParams },
            createElement(Activity, { mode }, createElement(Rows)),
          ),
        ),
      ),
    )
  open(address)
  await settle()
  const box = () => container.querySelector("input") as HTMLInputElement
  const type = async (word: string) => {
    for (let end = 1; end <= word.length; end++) {
      flushSync(() => data.table.setGlobalFilter(word.slice(0, end)))
      expect(box().value).toBe(word.slice(0, end))
      await settle(40)
    }
  }
  return {
    asked,
    data: () => data,
    open,
    [Symbol.dispose]: () => flushSync(() => root.unmount()),
    type,
  }
}

test("ten letters typed quickly ask the server once, after the last one", async () => {
  using page = await mount()
  await page.type("adalovelac")
  expect(page.asked).toEqual([""])
  await settle(350)
  expect(page.asked).toEqual(["", "adalovelac"])
})

test("a letter typed and deleted within the wait asks nothing", async () => {
  using page = await mount()
  await page.type("a")
  flushSync(() => page.data().table.setGlobalFilter(""))
  await settle(350)
  expect(page.asked).toEqual([""])
})

test("an emptied box asks at once", async () => {
  using page = await mount()
  await page.type("zz")
  await settle(350)
  flushSync(() => page.data().table.setGlobalFilter(""))
  await settle()
  expect(page.asked).toEqual(["", "zz", ""])
})

test("a sort right after a letter asks at once, with the search, and only once", async () => {
  using page = await mount()
  await page.type("ada")
  flushSync(() => page.data().table.setSorting([{ id: "name", desc: false }]))
  await settle()
  expect(page.asked).toEqual(["", "ada by name"])
  await settle(350)
  expect(page.asked).toEqual(["", "ada by name"])
})

test("a sort or a filter set and cleared within the wait never asks for the older search", async () => {
  using sorted = await mount()
  await sorted.type("gr")
  flushSync(() => sorted.data().table.setSorting([{ id: "name", desc: false }]))
  await settle(20)
  flushSync(() => sorted.data().table.setSorting([]))
  await settle(350)
  expect(sorted.asked).toEqual(["", "gr by name", "gr"])

  using filtered = await mount()
  await filtered.type("gr")
  flushSync(() => filtered.data().table.setColumnFilters([{ id: "name", value: ["Grace"] }]))
  await settle(20)
  flushSync(() => filtered.data().table.setColumnFilters([]))
  await settle(350)
  expect(filtered.asked).toEqual(["", "gr by name", "gr"])
})

test("a page opened with a search asks for it at once, and Reset and a new address do too", async () => {
  using page = await mount("?q=ada")
  expect(page.asked).toEqual(["ada"])
  flushSync(() => page.data().table.resetGlobalFilter())
  await settle()
  expect(page.asked).toEqual(["ada", ""])
  page.open("?q=grace")
  await settle()
  expect(page.asked).toEqual(["ada", "", "grace"])
})

test("a new address within the wait asks for its own search at once, and only once", async () => {
  using page = await mount()
  await page.type("ad")
  page.open("?q=grace")
  await settle()
  expect(page.asked).toEqual(["", "grace"])
  await settle(350)
  expect(page.asked).toEqual(["", "grace"])
})

test("a page left within the wait and opened again asks for its own search alone", async () => {
  using page = await mount("?q=ad")
  flushSync(() => page.data().table.setGlobalFilter("ada"))
  await settle(40)
  // WHY: Next hides a page that a person leaves, and keeps its state.
  page.open("?q=ad", "hidden")
  await settle(350)
  const left = page.asked.length
  page.open("?q=ad")
  await settle(350)
  expect(page.asked.slice(left)).toEqual(["ada"])
})

test("the selection empties at the first letter", async () => {
  using page = await mount()
  flushSync(() => page.data().table.toggleAllRowsSelected(true))
  expect(page.data().selected).toHaveLength(1)
  await page.type("a")
  expect(page.data().selected).toHaveLength(0)
})

test("a row ticked within the wait is not ticked for the new search", async () => {
  using page = await mount()
  await page.type("a")
  flushSync(() => page.data().table.toggleAllRowsSelected(true))
  expect(page.data().selected).toHaveLength(1)
  await settle(350)
  expect(page.asked).toEqual(["", "a"])
  expect(page.data().selected).toHaveLength(0)
})
