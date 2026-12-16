import { describe, expect, test } from "bun:test"

import { API, Client, enabled } from "../../../stack"

// WHY: the e2e stack lists the suite's peer in TRUSTED_PROXIES, so the forwarded address names the client, and a fresh one per run keeps this bucket apart.
const address = () => `1.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join(".")}`

describe.skipIf(!enabled)("packages/rate-limit/src/index.ts", () => {
  const anonymous = new Client(API)

  test("one client's anonymous requests reach 429 while another client's still pass", async () => {
    const client = address()
    const hit = (forwarded: string) =>
      anonymous.fetch("/", { headers: { "x-forwarded-for": forwarded } })

    const first = await hit(client)
    expect(first.status).toBe(200)
    const limit = Number(first.headers.get("ratelimit-limit"))
    let sent = 1
    let limited: Response | undefined
    while (sent <= limit && !limited) {
      const response = await hit(client)
      sent++
      if (response.status === 429) limited = response
      else expect(response.status).toBe(200)
    }

    expect(limited?.status).toBe(429)
    expect(sent).toBe(limit + 1)
    expect(await limited?.json()).toEqual({
      error: { code: "TOO_MANY_REQUESTS", message: "Too Many Requests" },
    })
    expect((await hit(address())).status).toBe(200)
  })
})
