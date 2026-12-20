import { expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { legCount } from "../../../../packages/scripts/src/test-legs"

const script = join(import.meta.dir, "../../../../packages/scripts/src/test-legs.ts")

test("one leg with no timings at all", () => {
  expect(legCount({}, ["a.test.ts", "b.test.ts"], 90_000)).toBe(1)
})

test("one leg more for each budget the total passes", () => {
  const files = ["a", "b", "c"]
  expect(legCount({ a: 30_000, b: 30_000, c: 30_000 }, files, 90_000)).toBe(1)
  expect(legCount({ a: 60_000, b: 60_000, c: 60_000 }, files, 90_000)).toBe(2)
  expect(legCount({ a: 100_000, b: 100_000, c: 100_000 }, files, 90_000)).toBe(3)
})

test("a file with no time weighs the mean of the known files", () => {
  expect(legCount({ a: 100_000, b: 100_000 }, ["a", "b", "c"], 100_000)).toBe(3)
})

test("never more legs than files", () => {
  expect(legCount({ a: 500_000 }, ["a"], 90_000)).toBe(1)
})

test("a file that no longer exists drops out", () => {
  expect(legCount({ a: 10_000, gone: 500_000 }, ["a"], 90_000)).toBe(1)
})

test("LEGS overrides the count and prints every leg", () => {
  const dir = mkdtempSync(join(tmpdir(), "test-legs-"))
  try {
    writeFileSync(join(dir, "t.json"), JSON.stringify({ files: {}, version: 1 }))
    const run = (env: Record<string, string>) =>
      Bun.spawnSync(["bun", script, "e2e", dir], {
        env: { ...process.env, ...env },
        stdout: "pipe",
      })
    expect(JSON.parse(run({ LEGS: "3" }).stdout.toString())).toEqual({ leg: [1, 2, 3], of: [3] })
    expect(JSON.parse(run({ LEGS: "" }).stdout.toString())).toEqual({ leg: [1], of: [1] })
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})
