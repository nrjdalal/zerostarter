import { describe, expect, test } from "bun:test"

import { openDom } from "../../../../../../../../dom"
import { web } from "../../../../../../../../root"

await openDom()

const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))
const { flexRender, useTable } = await import(web.resolve("@tanstack/react-table"))
const { applyColumnManager, features } =
  await import("../../../../../../../../../web/next/src/components/data-table")
const { activityColumnConfig, activityColumns } =
  await import("../../../../../../../../../web/next/src/app/(console)/console/activity/components/data-columns")

const event = {
  id: "1",
  actorId: null,
  action: "role.change",
  actor: "ada@example.com",
  summary: "Changed priya.sharma@example.com from member to admin",
  createdAt: "2026-01-21T13:06:25.712Z",
}

describe("web/next/src/app/(console)/console/activity/components/data-columns.tsx", () => {
  test("a summary folds onto more lines, since a finger opens no tooltip on a cut one", () => {
    const columns = applyColumnManager(activityColumns, activityColumnConfig)
    const Probe = () => {
      const table = useTable({ columns, data: [event], features })
      const cell = table
        .getRowModel()
        .rows[0].getAllCells()
        .find((each: { column: { id: string } }) => each.column.id === "summary")
      return flexRender(cell.column.columnDef.cell, cell.getContext())
    }
    expect(renderToStaticMarkup(createElement(Probe))).toBe(
      `<span class="min-w-0 wrap-break-word whitespace-normal text-muted-foreground">${event.summary}</span>`,
    )
  })
})
