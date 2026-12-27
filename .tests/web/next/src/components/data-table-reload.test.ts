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
const { createElement, useState } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { DataTable, textColumn, useDataTable } =
  await import("../../../../../web/next/src/components/data-table")
const { useBulkAction } = await import("../../../../../web/next/src/lib/api/bulk")
const { UserError } = await import("../../../../../web/next/src/lib/user-error")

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
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        createElement(NuqsTestingAdapter, { hasMemory: true }, createElement(Rows)),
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
    container,
    drop: (ids: string[]) => data.drop(ids),
    ids: () => data.table.getRowModel().rows.map((row) => row.id),
    more: () => data.tableProps.onLoadMore(),
    patch: (change: (row: Row) => Row) => data.patch(change),
    refetch: () => data.refetch(),
    refresh: () => data.refresh(),
    reload,
    root,
    server,
    sort: () => data.table.setSorting([{ id: "status", desc: false }]),
    statuses,
    text: () => container.textContent,
    total: () => data.tableProps.total,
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

test("a reload that fails shows its cause, and only the next rows that fail say so", async () => {
  const { more, refetch, root, server, statuses, text } = await mount()
  const cause = "You are offline."
  const nextRows = "Can't load more rows."
  const answers = async (run: () => unknown, fails: boolean) => {
    server.hold = fails ? Promise.reject(new UserError(cause)) : Promise.resolve()
    server.hold.catch(() => {})
    await run()
    await settle()
    return [cause, nextRows].filter((sentence) => text()?.includes(sentence))
  }

  expect(await answers(refetch, true)).toEqual([cause])
  expect(await answers(more, true)).toEqual([nextRows])
  expect(await answers(more, false)).toEqual([])
  expect(statuses()).toEqual(["Active", "Active"])
  expect(await answers(refetch, true)).toEqual([cause])
  expect(await answers(refetch, false)).toEqual([])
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

test("a row a write answered ok for shows it before the reload ends, and a refused row does not", async () => {
  const server = { hold: Promise.resolve() }
  const fetchPage = async () => {
    await server.hold
    const rows = [
      { id: "1", status: "Active" },
      { id: "2", status: "Active" },
    ]
    return { hasNextPage: false, page: 1, rows, total: 2 }
  }
  const columns = [textColumn<Row, "status">("status", "Status")]
  let data!: ReturnType<typeof useDataTable<Row>>
  let ban!: ReturnType<typeof useBulkAction<Row>>
  const Rows = () => {
    data = useDataTable<Row>({ columns, fetchPage, getRowId: (row) => row.id, queryKey: "rows" })
    ban = useBulkAction<Row>({
      message: () => ({ verb: "banned" }),
      onDone: (ids) => {
        data.patch((row) => (ids.includes(row.id) ? { ...row, status: "Banned" } : row))
        void data.refresh()
      },
      run: async () => ({
        data: {
          results: [
            { id: "1", ok: true },
            { id: "2", code: "FORBIDDEN", message: "Not yours to ban.", ok: false },
          ],
        },
        error: null,
      }),
      table: data.table,
    })
    return createElement(DataTable, { ...data.tableProps, "aria-label": "Rows" })
  }
  const root = createRoot(document.createElement("div"))
  const tree = createElement(
    QueryClientProvider,
    { client: new QueryClient() },
    createElement(NuqsTestingAdapter, null, createElement(Rows)),
  )
  flushSync(() => root.render(tree))
  await settle()

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  flushSync(() =>
    ban.ask(
      data.table.getRowModel().rows.map((row) => row.original),
      { arg: undefined, fromSelection: false },
    ),
  )
  flushSync(() => ban.dialog.onConfirm())
  await settle()

  expect(data.table.getRowModel().rows.map((row) => row.original.status)).toEqual([
    "Banned",
    "Active",
  ])
  answer.resolve()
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

test("a removed row leaves and the total falls before the reload ends", async () => {
  const { container, drop, ids, refetch, reload, root, server, total } = await mount()
  await reload(refetch)
  expect([ids(), total()]).toEqual([["1", "2"], 2])

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  drop(["1"])
  await settle()

  expect([ids(), total()]).toEqual([["2"], 1])
  expect(container.querySelector('[role="status"]')).toBeNull()
  drop(["2"])
  await settle()
  expect(container.textContent).toContain("No results")
  answer.resolve()
  await settle()
  flushSync(() => root.unmount())
})

test.each([
  ["the same view", false],
  ["a new sort", true],
])(
  "with every loaded row removed and more on the server, %s loads and never says it is empty",
  async (_, isSorted) => {
    const { container, drop, ids, root, server, sort } = await mount()

    const answer = Promise.withResolvers<void>()
    server.hold = answer.promise
    drop(["1"])
    await settle()
    if (isSorted) sort()
    await settle()
    expect(ids()).toEqual([])
    expect(container.textContent).not.toContain("No results")
    answer.resolve()
    await settle()

    expect(ids()).toEqual(["1"])
    flushSync(() => root.unmount())
  },
)

test("with every loaded row removed, a reload that fails ends on its cause and Try again", async () => {
  const { container, drop, ids, refetch, root, server, text } = await mount()
  const cause = "You are offline."

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  drop(["1"])
  await settle()
  expect(container.querySelector('[role="status"]')).not.toBeNull()
  answer.reject(new UserError(cause))
  await settle()

  expect(ids()).toEqual([])
  expect(container.querySelector('[role="status"]')).toBeNull()
  expect(text()).toContain(cause)
  expect(text()).toContain("Try again")
  expect(text()).not.toContain("No results")

  server.hold = Promise.resolve()
  await refetch()
  await settle()
  expect(ids()).toEqual(["1"])
  expect(text()).not.toContain(cause)
  flushSync(() => root.unmount())
})

test("a write saved before a new view has its first rows shows at once, and that view loads again", async () => {
  const { patch, refresh, root, server, sort, statuses } = await mount()

  const answer = Promise.withResolvers<void>()
  server.hold = answer.promise
  sort()
  await settle()
  server.status = "Banned"
  const fresh = Promise.withResolvers<void>()
  server.hold = fresh.promise
  patch((row) => ({ ...row, status: "Banned" }))
  const refreshed = refresh()
  await settle()
  expect(statuses()).toEqual(["Banned"])
  answer.resolve()
  await settle()
  fresh.resolve()
  await refreshed
  await settle()

  expect(statuses()).toEqual(["Banned"])
  flushSync(() => root.unmount())
})

test("a cell that lets go of its own value right after patch() never shows the old one again", async () => {
  const fetchPage = async () => ({
    hasNextPage: false,
    page: 1,
    rows: [{ id: "1", status: "Active" }],
    total: 1,
  })
  const columns = [textColumn<Row, "status">("status", "Status")]
  const shown: (string | undefined)[] = []
  let data!: ReturnType<typeof useDataTable<Row>>
  let setPending!: (value: string | null) => void
  const Cell = ({ status }: { status?: string }) => {
    const [pending, set] = useState(null)
    setPending = set
    shown.push(pending ? pending : status)
    return null
  }
  const Rows = () => {
    data = useDataTable<Row>({ columns, fetchPage, getRowId: (row) => row.id, queryKey: "rows" })
    return createElement(Cell, { status: data.table.getRowModel().rows[0]?.original.status })
  }
  const root = createRoot(document.createElement("div"))
  const tree = createElement(
    QueryClientProvider,
    { client: new QueryClient() },
    createElement(NuqsTestingAdapter, null, createElement(Rows)),
  )
  flushSync(() => root.render(tree))
  await settle()

  flushSync(() => setPending("Banned"))
  shown.length = 0
  data.patch((row) => ({ ...row, status: "Banned" }))
  setPending(null)
  await settle()

  expect(new Set(shown)).toEqual(new Set(["Banned"]))
  flushSync(() => root.unmount())
})
