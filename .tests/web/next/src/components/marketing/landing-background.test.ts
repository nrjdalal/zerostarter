import { describe, expect, test } from "bun:test"

import { cellsNear } from "../../../../../../web/next/src/components/marketing/landing-background"

const CELL = 80
const RADIUS = 192
const grid = { cols: 19, rows: 60 }

const byHand = (x: number, y: number) =>
  Array.from({ length: grid.cols * grid.rows }, (_, index) => index).filter((index) => {
    const cx = ((index % grid.cols) + 0.5) * CELL
    const cy = (Math.floor(index / grid.cols) + 0.5) * CELL
    return Math.hypot(x - cx, y - cy) < RADIUS
  })

describe("cellsNear", () => {
  test("finds the same icons as a look at every icon of the page", () => {
    for (let x = -300; x <= 1900; x += 37)
      for (let y = -300; y <= 5100; y += 143)
        expect(cellsNear(x, y, grid).map((cell) => cell.index)).toEqual(byHand(x, y))
  })

  test("touches a few icons however long the page is", () => {
    const counts = [60, 6000].map((rows) => cellsNear(700, 2000, { cols: 19, rows }).length)
    expect(counts[0]).toBeLessThanOrEqual(25)
    expect(counts[1]).toBe(counts[0])
  })
})
