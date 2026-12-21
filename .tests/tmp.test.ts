import { afterAll, expect, test } from "bun:test"
import { existsSync, writeFileSync } from "node:fs"

import { join } from "pathe"

import { tmpDir } from "./tmp"

const dir = tmpDir("cleanup")

// WHY: a file's hooks run in the order they register, and tmpDir registered its cleanup first, so the folder is already gone here.
afterAll(() => {
  expect(existsSync(dir)).toBe(false)
})

test("tmpDir makes a folder this file's end removes", () => {
  expect(existsSync(dir)).toBe(true)
  writeFileSync(join(dir, "note.txt"), "hi")
  expect(existsSync(join(dir, "note.txt"))).toBe(true)
})
