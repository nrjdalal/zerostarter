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

test("never more shards than files", () => {
  expect(shardCount({ a: 500_000 }, ["a"], 90_000)).toBe(1)
})

test("a file that no longer exists drops out", () => {
  expect(shardCount({ a: 10_000, gone: 500_000 }, ["a"], 90_000)).toBe(1)
})

test("SHARDS overrides the count and prints every shard", () => {
  const dir = mkdtempSync(join(tmpdir(), "test-shards-"))
  try {
    writeFileSync(join(dir, "t.json"), JSON.stringify({ files: {}, version: 1 }))
    const run = (env: Record<string, string>) =>
      Bun.spawnSync(["bun", script, "e2e", dir], {
        env: { ...process.env, ...env },
        stdout: "pipe",
      })
    expect(JSON.parse(run({ SHARDS: "3" }).stdout.toString())).toEqual({
      of: [3],
      shard: [1, 2, 3],
    })
    expect(JSON.parse(run({ SHARDS: "" }).stdout.toString())).toEqual({ of: [1], shard: [1] })
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})

test("reads a nested timings file keyed by the real e2e files", () => {
  const dir = mkdtempSync(join(tmpdir(), "test-shards-"))
  try {
    const root = join(import.meta.dir, "../../../..")
    const files = [...new Bun.Glob(".tests/**/*.e2e.test.ts").scanSync({ cwd: root })]
    mkdirSync(join(dir, "e2e-timings-1"))
    const slow = Object.fromEntries(files.map((file) => [file, 180_000]))
    writeFileSync(
      join(dir, "e2e-timings-1", "shard.json"),
      JSON.stringify({ files: slow, version: 1 }),
    )
    const out = Bun.spawnSync(["bun", script, "e2e", dir], {
      env: { ...process.env, SHARDS: "" },
      stdout: "pipe",
    })
    expect(JSON.parse(out.stdout.toString()).of).toEqual([files.length])
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})
