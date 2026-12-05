import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/ui/tooltip.tsx", import.meta.url),
).text()

const tooltip = source.slice(
  source.indexOf("function Tooltip("),
  source.indexOf("function TooltipTrigger("),
)

describe("Tooltip", () => {
  test("leaves the open delay to UI SDK's own default, 600 ms, as Base UI's was", () => {
    expect(tooltip).not.toContain("delay")
  })
})
