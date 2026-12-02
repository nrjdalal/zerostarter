import { expect, test } from "bun:test"

const read = (path: string) =>
  Bun.file(new URL(`../../../web/start/${path}`, import.meta.url)).text()

test("server.ts serves a prerendered page with the Cache-Control its route sends", async () => {
  const route = (await read("src/app/__root.tsx")).match(/const staticCache = "([^"]+)"/)?.[1]
  const served = (await read("server.ts")).match(/page\s*\? \{ "Cache-Control": "([^"]+)"/)?.[1]
  expect(route).toBeString()
  expect(served).toBe(route)
})
