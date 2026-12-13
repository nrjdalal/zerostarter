import { afterEach, describe, expect, mock, test } from "bun:test"

import { join } from "pathe"

import { scan } from "../../../glob"

mock.module("next/headers", () => ({
  cookies: async () => ({}),
  headers: async () => new Headers(),
}))
mock.module("@packages/env/web-next", () => ({
  env: { NEXT_PUBLIC_API_URL: "http://api.test", NEXT_PUBLIC_APP_URL: "http://app.test" },
}))

const entry = await import("../../../../packages/auth/src/next")
const { getSession } = entry

const realFetch = globalThis.fetch
const answer = (response: () => Promise<Response>) => {
  globalThis.fetch = (() => response()) as unknown as typeof fetch
}

afterEach(() => {
  globalThis.fetch = realFetch
})

test("@packages/auth/next exports the web's session read and its three gates", async () => {
  const pkg = await Bun.file(join(import.meta.dir, "../../../../packages/auth/package.json")).json()
  expect(pkg.exports["./next"].default).toBe("./dist/next.mjs")
  expect(pkg.exports["./hono"].default).toBe("./dist/hono.mjs")
  for (const name of [
    "assertConsoleAccess",
    "assertDashboardAccess",
    "getConsoleSession",
    "getSession",
  ] as const) {
    expect(typeof entry[name]).toBe("function")
  }
})

describe("getSession", () => {
  test("a signed-out answer reads as no session", async () => {
    answer(async () => new Response("null", { status: 200 }))
    expect(await getSession()).toBeNull()
    answer(async () => new Response("", { status: 401 }))
    expect(await getSession()).toBeNull()
  })

  test("it reads the API's get-session route, past the cookie cache when asked", async () => {
    const urls: string[] = []
    globalThis.fetch = (async (url: URL) => {
      urls.push(String(url))
      return new Response("null")
    }) as unknown as typeof fetch
    await getSession()
    await getSession({ disableCookieCache: true })
    expect(urls).toEqual([
      "http://api.test/api/auth/get-session",
      "http://api.test/api/auth/get-session?disableCookieCache=true",
    ])
  })

  test("a session answer reads as that session", async () => {
    answer(async () => Response.json({ session: { id: "s" }, user: { id: "u" } }))
    expect(await getSession()).toEqual({
      session: { id: "s" },
      user: { id: "u" },
    } as never)
  })

  test("an API that is down throws instead of reading as signed out", async () => {
    answer(async () => {
      throw new TypeError("fetch failed")
    })
    await expect(getSession()).rejects.toThrow()
  })

  test("an API that errors throws instead of reading as signed out", async () => {
    answer(async () => new Response("", { status: 503 }))
    await expect(getSession()).rejects.toThrow()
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
    await expect(getSession()).rejects.toThrow()
    expect(performance.now() - started).toBeLessThan(6000)
  }, 8000)
})

describe("the pages behind the session gate", () => {
  test("each is allowed to block on the session read, with its reason on the line above", async () => {
    const root = join(import.meta.dir, "../../../../web/next/src/app")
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
