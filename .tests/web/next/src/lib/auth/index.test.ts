import { afterEach, describe, expect, mock, test } from "bun:test"

mock.module("next/headers", () => ({ headers: async () => new Headers() }))
mock.module("@/lib/api/client", () => ({
  apiClient: {
    auth: { "get-session": { $url: () => new URL("http://api.test/api/auth/get-session") } },
  },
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
