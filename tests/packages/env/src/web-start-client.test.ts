import { describe, expect, test } from "bun:test"
import { join } from "node:path"

Object.assign(globalThis, { __BUILD_VERSION__: "1.2.3", __GIT_SHA__: "", __VERSION__: "1.2.3" })
Object.assign(process.env, {
  VITE_API_URL: "https://api.example.com",
  VITE_APP_URL: "https://example.com",
})

const root = join(import.meta.dir, "../../../..")

describe("web-start-client", () => {
  test("reads each public value from import.meta.env", async () => {
    const { env } = await import("../../../../packages/env/src/web-start-client")
    expect(env as Record<string, unknown>).toEqual({
      VITE_API_URL: "https://api.example.com",
      VITE_APP_URL: "https://example.com",
    })
  })

  test("holds the same public keys and values that web-start checks with zod", async () => {
    const { env } = await import("../../../../packages/env/src/web-start-client")
    const checked = (await import("../../../../packages/env/src/web-start")).env
    const publicOf = (values: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith("VITE_")))
    expect(publicOf({ ...checked })).toEqual(publicOf(env))
  })

  test("re-exports the build version", async () => {
    const client = await import("../../../../packages/env/src/web-start-client")
    expect(client.BUILD_VERSION).toBe("1.2.3")
  })

  test("the module the browser loads reads no process.env and imports no zod", async () => {
    const source = await Bun.file(join(root, "packages/env/src/web-start-client.ts")).text()
    expect(source).not.toMatch(/process\.env|from\s+"(zod|@\/lib\/polyfill|@\/lib\/node-env)"/)
  })
})
