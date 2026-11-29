import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/navbar.tsx", import.meta.url),
).text()

const entry = (href: string) =>
  source.split("\n").find((l) => l.includes(`{ href: "${href}"`)) ?? ""

describe("navbar links", () => {
  test("/docs and /blog predict their prefetch from the pointer", () => {
    expect(entry("/docs")).toContain("predict: true")
    expect(entry("/blog")).toContain("predict: true")
  })

  test("/hire keeps the default prefetch", () => {
    expect(entry("/hire")).not.toContain("predict")
  })

  test("both link lists render a predicted entry as a ForesightLink", () => {
    expect(source.match(/link\.predict \? ForesightLink : Link/g)?.length).toBe(2)
  })
})
