import { afterAll, describe, expect, test } from "bun:test"

const health = { environment: "local" as const, message: "ok", version: "1.2.3" }
const api = Bun.serve({ fetch: () => Response.json({ data: health }), port: 0 })
Object.assign(globalThis, { __BUILD_VERSION__: "1.2.3", __GIT_SHA__: "", __VERSION__: "1.2.3" })
Object.assign(process.env, {
  VITE_API_URL: api.url.origin,
  VITE_APP_URL: "https://example.com",
})
delete process.env.INTERNAL_API_URL

afterAll(() => api.stop())

describe("web/start/src/routes/index.tsx", () => {
  test("the page's one RPC call is typed by the API's own health route", async () => {
    const { apiClient, unwrap } = await import("../../../../../web/start/src/lib/api/client")
    const { data, error } = await unwrap(apiClient().health.$get())
    expect(error).toBeNull()
    expect(data).toEqual(health)
    const body = await (await apiClient().health.$get()).json()
    // @ts-expect-error the health response holds no such field, so this directive goes unused, an error, if the RPC type decays to any
    expect(body.data.uptime).toBeUndefined()
  })
})
