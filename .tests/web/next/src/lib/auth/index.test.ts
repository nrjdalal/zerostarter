import { afterEach, describe, expect, mock, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { scan } from "../../../../../glob"

// WHY: Bun applies a mock.module to every test file in the run, so each mock keeps the real module's exports and replaces only what this file needs.
const web = createRequire(join(import.meta.dir, "../../../../../../web/next/package.json"))
const nextHeaders = { ...(await import(web.resolve("next/headers"))) }
const client = { ...(await import("../../../../../../web/next/src/lib/api/client")) }
const session = { "get-session": { $url: () => new URL("http://api.test/api/auth/get-session") } }

mock.module("next/headers", () => ({ ...nextHeaders, headers: async () => new Headers() }))
mock.module("@/lib/api/client", () => ({
  ...client,
  apiClient: new Proxy(client.apiClient, {
    get: (target, key) => (key === "auth" ? session : Reflect.get(target, key)),
  }),
}))

const { auth } = await import("../../../../../../web/next/src/lib/auth")

const realFetch = globalThis.fetch
const answer = (response: () => Promise<Response>) => {
  globalThis.fetch = (() => response()) as unknown as typeof fetch
}

afterEach(() => {
  globalThis.fetch = realFetch
})

describe("auth.api.getSession", () => {
  test("a signed-out answer reads as no session", async () => {
    answer(async () => new Response("null", { status: 200 }))
    expect(await auth.api.getSession()).toBeNull()
    answer(async () => new Response("", { status: 401 }))
    expect(await auth.api.getSession()).toBeNull()
  })

  test("a session answer reads as that session", async () => {
    answer(async () => Response.json({ session: { id: "s" }, user: { id: "u" } }))
    expect(await auth.api.getSession()).toEqual({
      session: { id: "s" },
      user: { id: "u" },
    } as never)
  })

  test("an API that is down throws instead of reading as signed out", async () => {
    answer(async () => {
      throw new TypeError("fetch failed")
    })
    await expect(auth.api.getSession()).rejects.toThrow()
  })

  test("an API that errors throws instead of reading as signed out", async () => {
    answer(async () => new Response("", { status: 503 }))
    await expect(auth.api.getSession()).rejects.toThrow()
  })

  test("an API that never answers gives up after 5 s instead of holding the page", async () => {
    globalThis.fetch = ((_url: URL, init?: RequestInit) =>
      new Promise((resolve, reject) => {
        const late = setTimeout(() => resolve(new Response("null")), 6500)
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(late)
          reject(init.signal?.reason)
        })
      })) as unknown as typeof fetch
    const started = performance.now()
    await expect(auth.api.getSession()).rejects.toThrow()
    expect(performance.now() - started).toBeLessThan(6000)
  }, 8000)
})

describe("the pages behind the session gate", () => {
  test("each is allowed to block on the session read, with its reason on the line above", async () => {
    const root = join(import.meta.dir, "../../../../../../web/next/src/app")
    const pages: string[] = []
    const offenders: string[] = []
    for await (const file of scan("{(console),(protected)}/**/page.tsx", root)) {
      pages.push(file)
      const source = await Bun.file(join(root, file)).text()
      if (!/\n\/\/ WHY: [^\n]+\nexport const instant = false\n/.test(source)) offenders.push(file)
    }
    expect(pages.length).toBeGreaterThan(0)
    expect(offenders).toEqual([])
  })
})
