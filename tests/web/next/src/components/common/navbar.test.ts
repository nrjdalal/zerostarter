import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/navbar.tsx", import.meta.url),
).text()

const entry = (href: string) =>
  source.split("\n").find((l) => l.includes(`{ href: "${href}"`)) ?? ""

describe("navbar links", () => {
  test("/docs and /blog opt out of prefetch", () => {
    expect(entry("/docs")).toContain("prefetch: false")
    expect(entry("/blog")).toContain("prefetch: false")
  })

  test("/hire keeps the default prefetch", () => {
    expect(entry("/hire")).not.toContain("prefetch")
  })

  test("both link lists pass each entry's prefetch to its Link", () => {
    expect(source.match(/prefetch=\{link\.prefetch\}/g)?.length).toBe(2)
  })
})
