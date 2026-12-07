import { describe, expect, test } from "bun:test"

import { slugify } from "../../../../../web/next/src/lib/utils"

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
      "1234": "1234",
      "!!!": "",
      "-leading and trailing-": "leading-and-trailing",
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
