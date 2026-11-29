import { describe, expect, test } from "bun:test"

import { signInSchema } from "../../../../../web/next/src/lib/sign-in"

describe("signInSchema", () => {
  test("accepts and rejects each email as zod 4.6.7's email did", async () => {
    const zod = {
      "user@example.com": true,
      "first.last+tag@sub.example.co": true,
      "o'brien@example.ie": true,
      "user@localhost": false,
      "user@example": false,
      ".user@example.com": false,
      "user..name@example.com": false,
      "user.@example.com": false,
      "user@-example.com": false,
      "user@example.c": false,
      "": false,
      plain: false,
    }
    const ours: Record<string, boolean> = {}
    for (const email of Object.keys(zod)) {
      ours[email] = !(await signInSchema["~standard"].validate({ email })).issues
    }
    expect(ours).toEqual(zod)
  })

  test("names the email field and the message the form shows", async () => {
    expect(await signInSchema["~standard"].validate({ email: "plain" })).toEqual({
      issues: [{ message: "Please enter a valid email address.", path: ["email"] }],
    })
    expect(await signInSchema["~standard"].validate({ email: "user@example.com" })).toEqual({
      value: { email: "user@example.com" },
    })
  })
})
