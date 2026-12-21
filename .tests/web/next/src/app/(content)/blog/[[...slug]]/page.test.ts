import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../../../root"

const page = await Bun.file(fromRoot("web/next/src/app/(content)/blog/[[...slug]]/page.tsx")).text()

describe("web/next/src/app/(content)/blog/[[...slug]]/page.tsx", () => {
  test("is allowed to block, with its reason on the line above", () => {
    expect(page).toMatch(/\n\/\/ WHY: [^\n]+\nexport const instant = false\n/)
  })
})
