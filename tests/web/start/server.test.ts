import { expect, test } from "bun:test"
import { dirname, join } from "node:path"

const app = new URL("../../../web/start/", import.meta.url).pathname
const read = (path: string) => Bun.file(join(app, path)).text()

test("server.ts serves a prerendered page with the Cache-Control its route sends", async () => {
  const route = (await read("src/app/__root.tsx")).match(/const staticCache = "([^"]+)"/)?.[1]
  const served = (await read("server.ts")).match(/page\s*\? \{ "Cache-Control": "([^"]+)"/)?.[1]
  expect(route).toBeString()
  expect(served).toBe(route)
})

test("Start still sets the variable the root route reads while it prerenders", async () => {
  const start = Bun.resolveSync("@tanstack/react-start/plugin/vite", app)
  const plugin = dirname(Bun.resolveSync("@tanstack/start-plugin-core", start))
  const flag = (await read("src/app/__root.tsx")).match(/process\.env\.TSS_\w+/)?.[0]
  expect(flag).toBeString()
  expect(await Bun.file(join(plugin, "vite/prerender.js")).text()).toContain(`${flag} = `)
})
