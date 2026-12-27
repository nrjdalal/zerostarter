import { describe, expect, test } from "bun:test"

import { z } from "../../../../../web/next/src/lib/zod"

describe("@/lib/zod", () => {
  test("is Zod Mini, whose schemas carry no chained methods", () => {
    expect("min" in z.string()).toBe(false)
  })

  test.each([
    ["Fill this in.", z.string(), undefined],
    ["Fill this in.", z.string().check(z.minLength(1)), ""],
    ["Use at least 2 characters.", z.string().check(z.minLength(2)), "a"],
    ["Use 3 characters or fewer.", z.string().check(z.maxLength(3)), "abcd"],
    ["Check this field.", z.string(), 1],
    ["Check this field.", z.email(), "a"],
    ["Check this field.", z.number().check(z.minimum(2)), 1],
    ["Check this field.", z.array(z.string()).check(z.minLength(2)), ["a"]],
    ["Check this field.", z.enum(["a", "b"]), "c"],
    ["Its own words.", z.string().check(z.minLength(2, "Its own words.")), "a"],
  ])("a rule says %s", (message, schema, value) => {
    expect(schema.safeParse(value).error?.issues[0]?.message).toBe(message)
  })
})
