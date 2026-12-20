import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import {
  canonical,
  isObject,
  merge,
  readJson,
  sortKeys,
} from "../../../../../packages/scripts/src/lib/json"

const dirs: string[] = []

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
})

describe("json helpers", () => {
  test("isObject is true for a plain object alone", () => {
    expect(isObject({})).toBe(true)
    expect(isObject([])).toBe(false)
    expect(isObject(null)).toBe(false)
    expect(isObject("a")).toBe(false)
  })

  test("merge deep-merges objects, replaces anything else and removes a key set to null", () => {
    expect(merge({ a: { b: 1, c: 2 }, d: [1], e: 1 }, { a: { b: 3 }, d: [2], e: null })).toEqual({
      a: { b: 3, c: 2 },
      d: [2],
    })
  })

  test("sortKeys orders the keys A to Z", () => {
    expect(Object.keys(sortKeys(JSON.parse(`{"b":1,"a":2}`)))).toEqual(["a", "b"])
  })

  test("canonical ignores key order at every depth", () => {
    expect(canonical({ a: 1, b: { c: 1, d: 2 } })).toBe(
      canonical(JSON.parse(`{"b":{"d":2,"c":1},"a":1}`)),
    )
    expect(canonical({ a: 1 })).not.toBe(canonical({ a: 2 }))
  })

  test("readJson gives the parsed file, and undefined for a missing or unparsable one", async () => {
    const dir = mkdtempSync(join(tmpdir(), "json-"))
    dirs.push(dir)
    await Bun.write(join(dir, "ok.json"), '{"a":1}')
    await Bun.write(join(dir, "bad.json"), "{nope")
    expect(await readJson(join(dir, "ok.json"))).toEqual({ a: 1 })
    expect(await readJson(join(dir, "bad.json"))).toBeUndefined()
    expect(await readJson(join(dir, "none.json"))).toBeUndefined()
  })
})
