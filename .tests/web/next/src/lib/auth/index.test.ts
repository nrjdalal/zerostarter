import { afterEach, describe, expect, mock, spyOn, test } from "bun:test"

import { web } from "../../../../../root"

// WHY: Bun applies a mock.module to every test file in the run, so each mock keeps the real module's exports and replaces only what this file needs.
const nextHeaders = { ...(await import(web.resolve("next/headers"))) }
const client = { ...(await import("../../../../../../web/next/src/lib/api/client")) }
const session = { "get-session": { $url: () => new URL("http://api.test/api/auth/get-session") } }

mock.module("next/headers", () => ({
  ...nextHeaders,
  headers: async () => new Headers({ cookie: "session=s", host: "app.test" }),
}))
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

  test("the read carries the page's cookie and not its host, which another site's certificate refuses", async () => {
    let sent = new Headers()
    globalThis.fetch = (async (_url: URL, init?: RequestInit) => {
      sent = new Headers(init?.headers)
      return new Response("null")
    }) as unknown as typeof fetch
    await auth.api.getSession()
    expect(sent.get("cookie")).toBe("session=s")
    expect(sent.get("host")).toBeNull()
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
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))
      })) as unknown as typeof fetch
    // WHY: the read's own 5 s pass at once here
    const timeout = AbortSignal.timeout.bind(AbortSignal)
    using asked = spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(1))
    await expect(auth.api.getSession()).rejects.toThrow("timed out")
    expect(asked.mock.calls).toEqual([[5000]])
  })
})
