import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../web/next/src/components/data-table.tsx", import.meta.url),
).text()

const cell = source.slice(
  source.indexOf("export function DataTableCellText"),
  source.indexOf("export function DataTableToolbar"),
)

// WHY: UI SDK's Truncated Text pattern: the tooltip names its trigger and cancels its own open when the text fits.
describe("DataTableCellText's tooltip", () => {
  test("names its trigger, so UI SDK finds a name on a plain text span", () => {
    expect(cell).toMatch(/<Tooltip\b[^>]*\btype="label"/)
  })

  test("is always in the page, so the trigger's aria-labelledby points at a real element", () => {
    expect(cell).not.toMatch(/&&\s*<TooltipContent/)
  })

  test("cancels the open when the text fits, measured as it opens", () => {
    expect(cell).toMatch(/onOpenChange=\{\(open, details\) =>/)
    expect(cell).toMatch(/scrollWidth <= \w+\.clientWidth\) details\.cancel\(\)/)
  })
})
