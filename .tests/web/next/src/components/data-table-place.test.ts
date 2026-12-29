import { expect, test } from "bun:test"

import { openDom } from "../../../../dom"
import { web } from "../../../../root"

const { createElement, createRoot, flushSync } = await openDom()
const { Activity } = await import(web.resolve("react"))
const { useTable } = await import(web.resolve("@tanstack/react-table"))
const { DataTable, features } = await import("../../../../../web/next/src/components/data-table")

// WHY: happy-dom lays nothing out, so the region and each row get a height, which is what the virtualizer windows by.
Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 450 })
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 })
HTMLElement.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 800, 45)

const settle = () => new Promise((resolve) => setTimeout(resolve, 200))

// WHY: happy-dom has no Navigation API, whose key is the same on Back and new on a link.
const visit = (key?: string) =>
  Object.defineProperty(window, "navigation", {
    configurable: true,
    value: { currentEntry: { key } },
  })

type Row = { id: string; name: string }

test("Back shows a table at its place, and a link, a new sort, search or filter at the top", async () => {
  const data = Array.from({ length: 100 }, (_, index) => ({ id: `${index}`, name: `row ${index}` }))
  const columns = [{ accessorKey: "name" }]
  let table!: Parameters<typeof DataTable<Row>>[0]["table"]
  const Rows = () => {
    table = useTable({
      columns,
      data,
      features,
      getRowId: (row: Row) => row.id,
      manualFiltering: true,
      manualSorting: true,
    })
    return createElement(DataTable, { "aria-label": "Rows", table })
  }
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  const show = async (mode: "hidden" | "visible") => {
    flushSync(() => root.render(createElement(Activity, { mode }, createElement(Rows))))
    await settle()
  }
  visit()
  await show("visible")
  const region = container.querySelector('[role="region"]') as HTMLElement
  const scroll = async () => {
    region.scrollLeft = 60
    region.scrollTop = 900
    region.dispatchEvent(new Event("scroll"))
    await settle()
  }

  await scroll()
  // WHY: Next hides a page that a person leaves, keeps its state, and runs its effects again on the return.
  await show("hidden")
  await show("visible")
  expect(region.scrollTop).toBe(900)
  await show("hidden")
  // WHY: a browser puts a box that was moved in the DOM back to its start, with no scroll event.
  region.scrollLeft = 0
  region.scrollTop = 0
  visit("the first")
  await show("visible")
  expect(region.scrollLeft).toBe(60)
  expect(region.scrollTop).toBe(900)
  await show("hidden")
  region.scrollTop = 0
  visit()
  await show("visible")
  expect(region.scrollTop).toBe(900)
  await show("hidden")
  visit("a link's")
  await show("visible")
  expect(region.scrollTop).toBe(0)

  for (const change of [
    () => table.setSorting([{ id: "name", desc: true }]),
    () => table.setGlobalFilter("row"),
    () => table.setColumnFilters([{ id: "name", value: ["row"] }]),
    () => table.resetColumnFilters(),
  ]) {
    await scroll()
    flushSync(change)
    await settle()
    expect(region.scrollTop).toBe(0)
  }
  flushSync(() => root.unmount())
  container.remove()
})
