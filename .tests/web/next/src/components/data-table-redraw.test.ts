import { afterAll, expect, setSystemTime, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement, useState } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { useTable } = await import(web.resolve("@tanstack/react-table"))
const { DataTable, features } = await import("../../../../../web/next/src/components/data-table")

// WHY: happy-dom lays nothing out, so the region and each row get a height, which is what the virtualizer windows by.
Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 450 })
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 })
HTMLElement.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 800, 45)

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  setSystemTime()
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 200))

type Row = { id: string; name: string }

test("a scroll redraws no cell of a row already drawn, and a change of the table redraws it", async () => {
  setSystemTime(new Date("2026-01-01T00:00:00Z"))
  const drawn: Record<string, number> = {}
  const name = {
    accessorKey: "name",
    cell: ({ row }: { row: { getIsSelected: () => boolean; original: Row } }) => {
      drawn[row.original.id] = (drawn[row.original.id] ?? 0) + 1
      return `${row.original.name}${row.getIsSelected() ? " (picked)" : ""}`
    },
  }
  const id = { accessorKey: "id", cell: ({ row }: { row: { original: Row } }) => row.original.id }
  let table!: Parameters<typeof DataTable<Row>>[0]["table"]
  let setRows!: (rows: Row[]) => void
  let setColumns!: (columns: (typeof name)[]) => void
  const Rows = () => {
    const [data, setData] = useState(() =>
      Array.from({ length: 100 }, (_, index) => ({ id: `${index}`, name: `row ${index}` })),
    )
    const [columns, setDefs] = useState([name, id])
    setRows = setData
    setColumns = setDefs
    table = useTable({ columns, data, features, getRowId: (row: Row) => row.id })
    return createElement(DataTable, { "aria-label": "Rows", table })
  }
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  flushSync(() => root.render(createElement(Rows)))
  await settle()
  const region = container.querySelector('[role="region"]') as HTMLElement
  const row = (index: number) => container.querySelector(`[aria-rowindex="${index + 2}"]`)!
  const first = () => row(8).textContent
  const redrawn = async (change: () => void) => {
    const before = drawn["8"]
    flushSync(change)
    await settle()
    return drawn["8"] > before
  }
  expect(first()).toBe("row 88")

  const before = drawn["8"]
  region.scrollTop = 225
  region.dispatchEvent(new Event("scroll"))
  await settle()
  // WHY: proof the scroll moved the window, so the count below means a skipped redraw.
  expect(row(18)).not.toBeNull()
  expect(drawn["8"]).toBe(before)

  // WHY: a relative time in a cell is a minute old at most.
  setSystemTime(new Date("2026-01-01T00:01:00Z"))
  expect(
    await redrawn(() => {
      region.scrollTop = 270
      region.dispatchEvent(new Event("scroll"))
    }),
  ).toBe(true)

  expect(await redrawn(() => table.getRow("8").toggleSelected(true))).toBe(true)
  expect(first()).toBe("row 8 (picked)8")

  expect(await redrawn(() => table.getColumn("id")!.toggleVisibility(false))).toBe(true)
  expect(first()).toBe("row 8 (picked)")

  flushSync(() => table.getColumn("id")!.toggleVisibility(true))
  expect(await redrawn(() => setColumns([id, name]))).toBe(true)
  expect(first()).toBe("8row 8 (picked)")

  const width = () => (row(8).firstElementChild as HTMLElement).style.width
  expect(await redrawn(() => table.setColumnSizing({ id: 40 }))).toBe(true)
  expect(width()).toBe("calc(var(--spacing) * 40)")

  expect(
    await redrawn(() =>
      setRows(Array.from({ length: 100 }, (_, i) => ({ id: `${i}`, name: `new ${i}` }))),
    ),
  ).toBe(true)
  expect(first()).toBe("8new 8 (picked)")
  flushSync(() => root.unmount())
  container.remove()
})
