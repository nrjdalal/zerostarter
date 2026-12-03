import { describe, expect, test } from "bun:test"

import * as z from "../../../../../web/next/src/lib/zod"

describe("@/lib/zod", () => {
  test("turns Zod's JIT off before any schema is built, so a strict CSP never sees an eval probe", () => {
    expect(z.config().jitless).toBe(true)
  })

  test("is Zod Mini, whose schemas carry no chained methods", () => {
    expect("min" in z.string()).toBe(false)
  })

  test("keeps Zod's default messages in English", () => {
    const result = z.string().check(z.minLength(2)).safeParse("a")
    expect(result.error?.issues[0]?.message).toBe(
      "Too small: expected string to have >=2 characters",
    )
  })
})
