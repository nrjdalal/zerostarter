import { describe, expect, test } from "bun:test"

import { API, Client, enabled, WEB } from "../../../../stack"

const next = enabled && (await (await fetch(`${WEB}/`)).text()).includes("/_next/")

describe.skipIf(!enabled || next)("web/start/src/routes/index.tsx", () => {
  test("the page holds the API's version in its first HTML", async () => {
    const health = await new Client(API).json<{ data: { version: string } }>("/api/health")
    expect(health.status).toBe(200)
    const response = await new Client(WEB).fetch("/")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/html")
    expect(await response.text()).toContain(health.body.data.version)
  })

  test("the web origin proxies /api to the API", async () => {
    const direct = await new Client(API).json("/api/health")
    const proxied = await new Client(WEB).json("/api/health")
    expect(proxied.status).toBe(200)
    expect(proxied.body).toEqual(direct.body)
  })
})
