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
const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { DataTable, textColumn, useDataTable } =
  await import("../../../../../web/next/src/components/data-table")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

type Row = { id: string; status: string }

const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

test("a scroll to the end while a reload runs does not cancel it", async () => {
  const asked: number[] = []
  let status = "Active"
  let hold = Promise.resolve()
  const fetchPage = async ({ page }: { page: number }) => {
    asked.push(page)
    const answer = { id: `${page}`, status }
    await hold
    return { hasNextPage: page < 2, page, rows: [answer], total: 2 }
  }
  const columns = [textColumn<Row, "status">("status", "Status")]
  let data!: ReturnType<typeof useDataTable<Row>>
  const Rows = () => {
    data = useDataTable<Row>({ columns, fetchPage, getRowId: (row) => row.id, queryKey: "rows" })
    return createElement(DataTable, { ...data.tableProps, "aria-label": "Rows" })
  }
  const container = document.createElement("div")
  const root = createRoot(container)
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(NuqsTestingAdapter, null, createElement(Rows)),
      ),
    ),
  )
  // WHY: happy-dom lays nothing out, so the region's height is set by hand: tall keeps the end far off.
  const region = container.querySelector('[role="region"]') as HTMLElement
  let height = 1000
  Object.defineProperty(region, "scrollHeight", { get: () => height })
  await settle()
  expect(asked).toEqual([1])

  status = "Banned"
  const reload = Promise.withResolvers<void>()
  hold = reload.promise
  const refreshed = data.refresh()
  await settle()
  height = 0
  region.dispatchEvent(new Event("scroll"))
  await settle()
  reload.resolve()
  await refreshed
  await settle()

  expect(data.table.getRowModel().rows.map((row) => row.original.status)).toEqual([
    "Banned",
    "Banned",
  ])
  expect(asked).toEqual([1, 1, 2])
  flushSync(() => root.unmount())
})
