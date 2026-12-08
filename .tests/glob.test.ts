import { describe, expect, test } from "bun:test"

import { posix } from "./glob"

describe("scanned paths compare the same on every platform", () => {
  test("a Windows path comes back with forward slashes", () => {
    expect(posix("api\\hono\\src\\lib\\error.ts")).toBe("api/hono/src/lib/error.ts")
  })
})
