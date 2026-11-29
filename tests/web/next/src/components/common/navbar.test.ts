import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/navbar.tsx", import.meta.url),
).text()

const entry = (href: string) =>
  source.split("\n").find((l) => l.includes(`{ href: "${href}"`)) ?? ""

describe("navbar links", () => {
  test("/docs, /blog and /hire predict their prefetch from the pointer", () => {
    for (const href of ["/docs", "/blog", "/hire"]) expect(entry(href)).toContain("predict: true")
  })

  test("both link lists render a predicted entry as a ForesightLink", () => {
    expect(source.match(/link\.predict \? ForesightLink : Link/g)?.length).toBe(2)
  })
})
