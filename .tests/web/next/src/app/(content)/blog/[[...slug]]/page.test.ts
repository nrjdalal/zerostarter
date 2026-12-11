import { describe, expect, test } from "bun:test"

const page = await Bun.file(
  new URL(
    "../../../../../../../../web/next/src/app/(content)/blog/[[...slug]]/page.tsx",
    import.meta.url,
  ),
).text()

describe("web/next/src/app/(content)/blog/[[...slug]]/page.tsx", () => {
  test("is allowed to block, with its reason on the line above", () => {
    expect(page).toMatch(/\n\/\/ WHY: [^\n]+\nexport const instant = false\n/)
  })
})
