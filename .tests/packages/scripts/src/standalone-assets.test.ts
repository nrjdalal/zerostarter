import { afterEach, beforeEach, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { dirname, join } from "pathe"

import { copyStandaloneAssets } from "../../../../packages/scripts/src/standalone-assets"

let root: string
let app: string
const put = (path: string, text = path) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "zs-standalone-"))
  app = join(root, "web/next")
  put(join(app, ".next/static/chunks/main.js"))
  put(join(app, "public/marketing/zod.svg"))
})
afterEach(() => {
  rmSync(root, { force: true, recursive: true })
})

test("copies .next/static and public beside the standalone server", () => {
  put(join(app, ".next/standalone/web/next/server.js"))
  expect(copyStandaloneAssets(app, root)).toBe(true)
  const server = join(app, ".next/standalone/web/next")
  expect(readFileSync(join(server, ".next/static/chunks/main.js"), "utf8")).toBe(
    join(app, ".next/static/chunks/main.js"),
  )
  expect(readFileSync(join(server, "public/marketing/zod.svg"), "utf8")).toBe(
    join(app, "public/marketing/zod.svg"),
  )
})

test("leaves a build with no standalone output as it is", () => {
  expect(copyStandaloneAssets(app, root)).toBe(false)
  expect(existsSync(join(app, ".next/standalone"))).toBe(false)
})
