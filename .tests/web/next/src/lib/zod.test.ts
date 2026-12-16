import { describe, expect, test } from "bun:test"

import { z } from "../../../../../web/next/src/lib/zod"

const messages = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message)

describe("@/lib/zod", () => {
  test("is Zod Mini, whose schemas carry no chained methods", () => {
    expect("min" in z.string()).toBe(false)
  })

  test("keeps Zod's default messages in English", () => {
    const result = z.string().safeParse(1)
    expect(result.error?.issues[0]?.message).toBe("Invalid input: expected string, received number")
  })
})

describe("a string's length limits", () => {
  test("z.maxLength refuses an over-long value in plain words", () => {
    expect(messages(z.string().check(z.maxLength(4)).safeParse("abcde"))).toEqual([
      "Use 4 characters or fewer.",
    ])
  })

  test("z.minLength refuses a too-short value in plain words", () => {
    expect(messages(z.string().check(z.minLength(2)).safeParse("A"))).toEqual([
      "Use 2 characters or more.",
    ])
  })

  test("a check's own message still wins", () => {
    expect(
      messages(
        z
          .string()
          .check(z.maxLength(1, { error: "Too long." }))
          .safeParse("ab"),
      ),
    ).toEqual(["Too long."])
  })

  test("other issues keep Zod's English messages", () => {
    expect(messages(z.array(z.string()).check(z.maxLength(1)).safeParse(["a", "b"]))).toEqual([
      "Too big: expected array to have <=1 items",
    ])
    expect(messages(z.string().safeParse(1))).toEqual([
      "Invalid input: expected string, received number",
    ])
  })

  test("an over-long value stops the checks after it only with abort", () => {
    const rule = (abort: boolean) =>
      z.string().check(
        z.maxLength(4, { abort }),
        z.refine(() => false, { message: "rule" }),
      )
    expect(messages(rule(true).safeParse("abcde"))).toEqual(["Use 4 characters or fewer."])
    expect(messages(rule(false).safeParse("abcde"))).toEqual(["Use 4 characters or fewer.", "rule"])
  })
})
