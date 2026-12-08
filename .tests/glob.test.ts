import { describe, expect, test } from "bun:test"

import { normalize } from "pathe"

describe("scanned paths compare the same on every platform", () => {
  test("a Windows path comes back with forward slashes", () => {
    expect(normalize("api\\hono\\src\\lib\\error.ts")).toBe("api/hono/src/lib/error.ts")
  })
})
