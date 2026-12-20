import { expect, test } from "bun:test"

import { scan } from "./glob"

// WHY: root.ts defines the root and this file holds the banned shapes themselves, so the scan skips both
const SKIP = new Set(["conventions.test.ts", "root.ts"])

const banned = [/join\(import\.meta\.dir/g, /new URL\([\s\S]*?import\.meta\.url/g]

const sites = async () => {
  const found = new Set<string>()
  for await (const path of scan("**/*.ts", import.meta.dir)) {
    if (SKIP.has(path)) continue
    const text = await Bun.file(new URL(path, import.meta.url)).text()
    for (const re of banned) {
      for (const m of text.matchAll(re)) {
        found.add(`${path}:${text.slice(0, m.index).split("\n").length}`)
      }
    }
  }
  return [...found].sort()
}

test("no test computes paths from import.meta outside root.ts", async () => {
  expect(await sites()).toEqual([])
})
