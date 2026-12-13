import { describe, expect, test } from "bun:test"

import { API, Client, enabled } from "../../../../stack"

// The suite reaches the stack from this machine, a private peer, so the address it forwards names the client. A fresh public address per run keeps this test's bucket apart from the rest of the suite and from an earlier run inside the same window.
const address = () => `1.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join(".")}`

describe.skipIf(!enabled)("api/hono/src/middlewares/rate-limiter.ts", () => {
  const anonymous = new Client(API)

  test("one client's anonymous requests reach 429 while another client's still pass", async () => {
    const client = address()
    const hit = (forwarded: string) =>
      anonymous.fetch("/", { headers: { "x-forwarded-for": forwarded } })

    let sent = 0
    let limited: Response | undefined
    while (sent < 1000 && !limited) {
      const response = await hit(client)
      sent++
      if (response.status === 429) limited = response
      else expect(response.status).toBe(200)
    }

    expect(limited?.status).toBe(429)
    expect(sent).toBeGreaterThan(1)
    expect(await limited?.json()).toEqual({
      error: { code: "TOO_MANY_REQUESTS", message: "Too Many Requests" },
    })
    expect((await hit(address())).status).toBe(200)
  })
})
