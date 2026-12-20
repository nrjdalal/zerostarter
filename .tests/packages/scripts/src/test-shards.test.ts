import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { shardCount } from "../../../../packages/scripts/src/test-shards"

const script = join(import.meta.dir, "../../../../packages/scripts/src/test-shards.ts")

test("one shard with no timings at all", () => {
  expect(shardCount({}, ["a.test.ts", "b.test.ts"], 90_000)).toBe(1)
})

test("one shard more for each budget the total passes", () => {
  const files = ["a", "b", "c"]
  expect(shardCount({ a: 30_000, b: 30_000, c: 30_000 }, files, 90_000)).toBe(1)
  expect(shardCount({ a: 60_000, b: 60_000, c: 60_000 }, files, 90_000)).toBe(2)
  expect(shardCount({ a: 100_000, b: 100_000, c: 100_000 }, files, 90_000)).toBe(3)
})

test("a file with no time weighs the mean of the known files", () => {
  expect(shardCount({ a: 100_000, b: 100_000 }, ["a", "b", "c"], 100_000)).toBe(3)
})

test("a file that no longer exists drops out", () => {
  expect(shardCount({ a: 10_000, gone: 500_000 }, ["a"], 90_000)).toBe(1)
})

const root = join(import.meta.dir, "../../../..")

test.each([
  ["e2e", ".tests/**/*.e2e.test.ts", 180_000, (count: number) => count],
  ["unit", ".tests/**/*.test.{ts,tsx}", 60_000, (count: number) => Math.ceil(count / 2)],
] as const)("reads nested timings keyed by the real %s files", (suite, glob, ms, expected) => {
  const dir = mkdtempSync(join(tmpdir(), "test-shards-"))
  try {
    const files = [...new Bun.Glob(glob).scanSync({ cwd: root })]
    mkdirSync(join(dir, `${suite}-timings-1`))
    const timings = Object.fromEntries(files.map((file) => [file, ms]))
    writeFileSync(
      join(dir, `${suite}-timings-1`, "shard.json"),
      JSON.stringify({ files: timings, version: 1 }),
    )
    const out = Bun.spawnSync(["bun", script, suite, dir], { stdout: "pipe" })
    expect(JSON.parse(out.stdout.toString()).of).toEqual([expected(files.length)])
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})
