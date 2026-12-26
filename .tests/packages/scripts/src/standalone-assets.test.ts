import { beforeEach, expect, test } from "bun:test"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"

import { dirname, join } from "pathe"

import { copyStandaloneAssets } from "../../../../packages/scripts/src/standalone-assets"
import { tmpDir } from "../../../tmp"

let root: string
let app: string
const put = (path: string, text = path) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

beforeEach(() => {
  root = tmpDir("standalone")
  app = join(root, "web/next")
  put(join(app, ".next/static/chunks/main.js"))
  put(join(app, "public/marketing/zod.svg"))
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

test("takes the trace lists out of the standalone server and leaves the build's own", () => {
  const trace = ".next/server/app/page.js.nft.json"
  const server = join(app, ".next/standalone/web/next")
  put(join(app, trace))
  put(join(server, trace))
  put(join(server, ".next/server/app/page.js"))
  copyStandaloneAssets(app, root)
  expect(existsSync(join(server, trace))).toBe(false)
  expect(existsSync(join(server, ".next/server/app/page.js"))).toBe(true)
  expect(existsSync(join(app, trace))).toBe(true)
})

test("leaves a build with no standalone output as it is", () => {
  expect(copyStandaloneAssets(app, root)).toBe(false)
  expect(existsSync(join(app, ".next/standalone"))).toBe(false)
})
