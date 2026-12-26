import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

// WHY: the table imports the ESM builds, and the context lives per build, so the providers come from the same ones.
const { onlineManager, QueryClient, QueryClientProvider } = await import(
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

// WHY: page 1 of 2 is loaded and the end is far off; reload() starts a reload, after a write unless told otherwise, and scrolls to the end while it is out.
const mount = async () => {
  const server = { hold: Promise.resolve(), status: "Active" }
  const asked: number[] = []
  const fetchPage = async ({ page }: { page: number }) => {
    asked.push(page)
    const answer = { id: `${page}`, status: server.status }
    await server.hold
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

  const reload = async (start: () => Promise<unknown> = () => data.refresh()) => {
    server.status = "Banned"
    const refreshed = start()
    await settle()
    height = 0
    region.dispatchEvent(new Event("scroll"))
    await settle()
    return refreshed
  }
  const statuses = () => data.table.getRowModel().rows.map((row) => row.original.status)
  return {
    asked,
    refetch: () => data.refetch(),
    reload,
    root,
    server,
    statuses,
  }
}

test("a scroll to the end while a reload runs does not cancel it", async () => {
  const { asked, reload, root, server, statuses } = await mount()
  expect(asked).toEqual([1])

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  const reloaded = reload()
  await new Promise((resolve) => setTimeout(resolve, 150))
  answer.resolve()
  await reloaded
  await settle()

  expect(statuses()).toEqual(["Banned", "Banned"])
  expect(asked).toEqual([1, 1, 2])
  flushSync(() => root.unmount())
})

test("a scroll to the end while a reload waits for the network does not cancel it", async () => {
  const { asked, reload, root, statuses } = await mount()

  onlineManager.setOnline(false)
  await reload()
  onlineManager.setOnline(true)
  await settle()

  expect(statuses()).toEqual(["Banned", "Banned"])
  expect(asked).toEqual([1, 1, 2])
  flushSync(() => root.unmount())
})

test("the next rows do not wait for a reload that no write started, such as a return to the tab", async () => {
  const { asked, refetch, reload, root, server } = await mount()

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  const reloaded = reload(refetch)
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(asked).toEqual([1, 1, 2])
  answer.resolve()
  await reloaded
  await settle()
  flushSync(() => root.unmount())
})

test("a write saved while such a reload runs holds the next rows too", async () => {
  const { asked, refetch, reload, root, server, statuses } = await mount()

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  refetch()
  await settle()
  const reloaded = reload()
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(asked).toEqual([1, 1, 1])
  answer.resolve()
  await reloaded
  await settle()

  expect(statuses()).toEqual(["Banned", "Banned"])
  expect(asked).toEqual([1, 1, 1, 2])
  flushSync(() => root.unmount())
})
