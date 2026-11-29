import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/not-found.tsx", () => {
  test("an unknown path is not found, as a page", async () => {
    const response = await new Client(WEB).fetch("/nothing-here")
    expect(response.status).toBe(404)
    expect(response.headers.get("content-type")).toContain("text/html")
  })
})
