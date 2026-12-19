import { afterEach, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { healthQuery } from "../../../../../../web/next/src/components/marketing/api-status"

const web = createRequire(join(import.meta.dir, "../../../../../../web/next/package.json"))
const { QueryClient } = await import(web.resolve("@tanstack/react-query"))

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const answer = (status: number, body: unknown) => {
  globalThis.fetch = (async () => Response.json(body, { status })) as unknown as typeof fetch
}

describe("healthQuery", () => {
  test("one queryOptions keys the REST health poll, so a reader and an invalidation share it", () => {
    expect([...healthQuery.queryKey]).toEqual(["api-health"])
    expect(healthQuery.refetchInterval).toBe(30000)
  })

  test("resolves to the health payload when the API answers ok", async () => {
    answer(200, { data: { message: "ok" } })
    const data = await new QueryClient().fetchQuery(healthQuery)
    expect(data).toEqual({ message: "ok" })
  })

  test("rejects with the API's message when it answers an error", async () => {
    answer(503, { error: { code: "INTERNAL_SERVER_ERROR", message: "down" } })
    await expect(new QueryClient().fetchQuery({ ...healthQuery, retry: false })).rejects.toThrow(
      "down",
    )
  })
})
