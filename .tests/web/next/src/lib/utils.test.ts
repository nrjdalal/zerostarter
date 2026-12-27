import { describe, expect, test } from "bun:test"

import { isActive, slugify } from "../../../../../web/next/src/lib/utils"

describe("slugify", () => {
  test("gives the slug zod 4.6.7's slugify gave for each input", () => {
    expect(
      Object.fromEntries(
        [
          "My Team",
          "  Hello,   World!  ",
          "already-a-slug",
          "under_score and--dashes",
          "-leading and trailing-",
          "Ünïcödé café",
          "1234",
          "!!!",
        ].map((value) => [value, slugify(value)]),
      ),
    ).toEqual({
      "-leading and trailing-": "leading-and-trailing",
      "!!!": "",
      "1234": "1234",
      "already-a-slug": "already-a-slug",
      "  Hello,   World!  ": "hello-world",
      "My Team": "my-team",
      "under_score and--dashes": "under-score-and-dashes",
      "Ünïcödé café": "ncd-caf",
    })
  })

  test("adds a suffix of the asked length", () => {
    expect(slugify("My Team", 4)).toMatch(/^my-team-[A-Za-z0-9]{4}$/)
  })
})

describe("isActive", () => {
  test("marks a page whose address the browser encodes, whichever side is encoded", () => {
    expect(isActive("/docs/caf%C3%A9", "/docs/café")).toBe(true)
    expect(isActive("/docs/caf%C3%A9", "/docs/caf%C3%A9")).toBe(true)
    expect(isActive("/docs/caf%C3%A9/menu", "/docs/café", { exact: false })).toBe(true)
    expect(isActive("/docs/caf%C3%A9", "/docs/cafe")).toBe(false)
  })

  test("reads an address that cannot be decoded as it is", () => {
    expect(isActive("/docs/50%", "/docs/50%")).toBe(true)
    expect(isActive("/docs/50%", "/docs/setup")).toBe(false)
  })

  test("marks a plain page as before", () => {
    expect(isActive(null, "/docs")).toBe(false)
    expect(isActive("/docs", "/docs")).toBe(true)
    expect(isActive("/docs/", "/docs")).toBe(true)
    expect(isActive("/docs/setup", "/docs")).toBe(false)
    expect(isActive("/docs/setup", "/docs", { exact: false })).toBe(true)
    expect(isActive("/docsearch", "/docs", { exact: false })).toBe(false)
  })
})
