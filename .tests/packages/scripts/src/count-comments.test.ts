import { describe, expect, test } from "bun:test"
import { rmSync, writeFileSync } from "node:fs"

import { join } from "pathe"

import {
  baseCounts,
  checkCounts,
  renamedFiles,
  resolveBase,
  scanFiles,
} from "../../../../packages/scripts/src/count-comments"
import { git } from "../../../git"
import { tmpDir } from "../../../tmp"

describe("checkCounts", () => {
  test("a file above its base count fails, a file new to the base has none allowed", () => {
    expect(checkCounts({ "a.ts": 3, "b.ts": 1 }, { "a.ts": 2 })).toEqual([
      "a.ts: 3 comment lines, 2 on canary",
      "b.ts: 1 comment line, 0 on canary",
    ])
  })

  test("equal and lower counts pass", () => {
    expect(checkCounts({ "a.ts": 2, "b.ts": 0 }, { "a.ts": 2, "b.ts": 5 })).toEqual([])
  })
})

describe("against a base commit", () => {
  const scratch = () => {
    const root = tmpDir("count-comments")
    git(root, "init", "-q", "-b", "canary")
    writeFileSync(join(root, "a.ts"), "// one\nconst a = 1\n")
    git(root, "add", ".")
    git(root, "commit", "-q", "-m", "base")
    return root
  }

  test("the base itself passes, since it compares with itself", async () => {
    const root = scratch()
    const base = await baseCounts(root, ["a.ts"], "canary")
    expect(base).toEqual({ "a.ts": 1 })
    expect(checkCounts(await scanFiles(root, ["a.ts"]), base)).toEqual([])
  })

  test("a rise in a file and a new file with a comment fail, a fall passes", async () => {
    const root = scratch()
    writeFileSync(join(root, "a.ts"), "// one\n// two\nconst a = 1\n")
    writeFileSync(join(root, "b.ts"), "// new\n")
    const files = ["a.ts", "b.ts"]
    const base = await baseCounts(root, files, "canary")
    expect(checkCounts(await scanFiles(root, files), base)).toEqual([
      "a.ts: 2 comment lines, 1 on canary",
      "b.ts: 1 comment line, 0 on canary",
    ])
    writeFileSync(join(root, "a.ts"), "const a = 1\n")
    expect(checkCounts(await scanFiles(root, ["a.ts"]), base)).toEqual([])
  })

  test("a new WHY: marker passes in a file and in a file new to the base, a new plain comment still fails", async () => {
    const root = scratch()
    writeFileSync(join(root, "a.ts"), "// one\n// WHY: the base rounds down\nconst a = 1\n")
    writeFileSync(join(root, "b.ts"), "const b = 2 // WHY: two is the floor\n")
    const files = ["a.ts", "b.ts"]
    const base = await baseCounts(root, files, "canary")
    expect(checkCounts(await scanFiles(root, files), base)).toEqual([])
    writeFileSync(join(root, "a.ts"), "// one\n// two\nconst a = 1\n")
    expect(checkCounts(await scanFiles(root, ["a.ts"]), base)).toEqual([
      "a.ts: 2 comment lines, 1 on canary",
    ])
  })

  test("a repo with no origin/canary has no base, so the check skips", () => {
    expect(resolveBase(scratch())).toBeNull()
  })

  test("a file deleted from disk but still tracked is skipped", async () => {
    const root = scratch()
    writeFileSync(join(root, "b.ts"), "// two\n")
    expect(await scanFiles(root, ["a.ts", "gone.ts", "b.ts"])).toEqual({ "a.ts": 1, "b.ts": 1 })
    rmSync(join(root, "a.ts"))
    expect(await scanFiles(root, ["a.ts"])).toEqual({})
  })

  test("a renamed file is compared with its old path", async () => {
    const root = scratch()
    git(root, "mv", "a.ts", "c.ts")
    const files = ["c.ts"]
    const renames = renamedFiles(root, "canary")
    expect(renames).toEqual({ "c.ts": "a.ts" })
    const base = await baseCounts(root, files, "canary", renames)
    expect(checkCounts(await scanFiles(root, files), base)).toEqual([])
  })
})
