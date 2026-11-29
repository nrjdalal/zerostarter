import { describe, expect, test } from "bun:test"
import { join } from "node:path"

import {
  checkCounts,
  commentLines,
  scanFiles,
} from "../../../../packages/scripts/src/check-comments"
import counts from "../../../../packages/scripts/src/comment-counts.json"

describe("commentLines", () => {
  test("counts a line comment, a trailing one and each line of a block", () => {
    const text = ["// one", "const a = 1 // two", "/* three", "four */", "const b = 2"].join("\n")
    expect(commentLines(text)).toBe(4)
  })

  test("reads a slash inside a string, a template or an escaped regex as code", () => {
    const text = [
      'const url = "https://example.com"',
      "const t = `// not a comment ${1 + 1}`",
      "const re = /^https?:\\/\\//",
    ].join("\n")
    expect(commentLines(text)).toBe(0)
  })

  test("leaves directives and a licence block out", () => {
    const text = [
      "// oxlint-disable-next-line no-control-regex",
      "// @ts-expect-error: the fixture is wrong on purpose",
      '/// <reference types="bun" />',
      "/*",
      "Apache License",
      "*/",
      "// a plain comment",
    ].join("\n")
    expect(commentLines(text)).toBe(1)
  })
})

describe("checkCounts", () => {
  test("a file above its entry fails, a new file has none allowed", () => {
    const problems = checkCounts({ "a.ts": 3, "b.ts": 1 }, { "a.ts": 2 })
    expect(problems).toEqual([
      "a.ts: 3 comment lines, 2 allowed",
      "b.ts: 1 comment line, 0 allowed",
    ])
  })

  test("a file below its entry fails until the entry is lowered", () => {
    expect(checkCounts({ "a.ts": 1 }, { "a.ts": 2 })).toEqual([
      "a.ts: 1 comment line, 2 allowed: lower its entry in comment-counts.json",
    ])
  })

  test("a file that is gone fails until its entry is dropped", () => {
    expect(checkCounts({}, { "gone.ts": 2 })).toEqual([
      "gone.ts: has no comment lines left: drop its entry from comment-counts.json",
    ])
  })

  test("equal counts pass", () => {
    expect(checkCounts({ "a.ts": 2 }, { "a.ts": 2 })).toEqual([])
  })
})

describe("the repo", () => {
  test("every tracked source file holds the comment lines its entry allows", async () => {
    const root = join(import.meta.dir, "../../../..")
    const tracked = new TextDecoder()
      .decode(Bun.spawnSync(["git", "ls-files"], { cwd: root }).stdout)
      .split("\n")
      .filter(Boolean)
    expect(checkCounts(await scanFiles(root, tracked), counts)).toEqual([])
  })
})
