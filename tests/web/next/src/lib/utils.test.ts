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
      "My Team": "my-team",
      "  Hello,   World!  ": "hello-world",
      "already-a-slug": "already-a-slug",
      "under_score and--dashes": "under-score-and-dashes",
      "-leading and trailing-": "leading-and-trailing",
      "Ünïcödé café": "ncd-caf",
      "1234": "1234",
      "!!!": "",
    })
  })

  test("adds a suffix of the asked length", () => {
    expect(slugify("My Team", 4)).toMatch(/^my-team-[A-Za-z0-9]{4}$/)
  })
})
