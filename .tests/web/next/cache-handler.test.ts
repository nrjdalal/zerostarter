import { expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { createRequire } from "node:module"

import { fromRoot } from "../../root"
import { tmpDir } from "../../tmp"

const web = createRequire(fromRoot("web/next/package.json"))
const { nodeFs } = web("next/dist/server/lib/node-fs-methods")
const CacheHandler = web("./cache-handler.cjs")

const serverDistDir = tmpDir("cache-handler")

test("a page that is gone replaces its stored copy", async () => {
  const server = () => new CacheHandler({ flushToDisk: true, fs: nodeFs, serverDistDir })
  const page = { body: Buffer.from("page"), headers: {}, kind: "APP_ROUTE" }
  await server().set("/page", { ...page, status: 200 }, {})
  await server().set("/page", { ...page, status: 404 }, {})
  expect((await server().get("/page", { kind: "APP_ROUTE" })).value.status).toBe(404)

  await server().set("/other", { ...page, status: 404 }, {})
  expect(await server().get("/other", { kind: "APP_ROUTE" })).toBeNull()
  expect(existsSync(`${serverDistDir}/app/other.body`)).toBe(false)
})
