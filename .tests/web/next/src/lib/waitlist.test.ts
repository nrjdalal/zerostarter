import { describe, expect, test } from "bun:test"

import { waitlistEmails } from "../../../../../web/next/src/lib/waitlist"

describe("waitlistEmails", () => {
  const signups = [
    { email: "second@example.com", createdAt: "2026-07-20T10:00:00.000Z" },
    { email: "first@example.com", createdAt: "2026-07-19T10:00:00.000Z" },
  ]

  test("one address per line, so it pastes into whatever sends the mail", () => {
    expect(waitlistEmails(signups)).toBe("first@example.com\nsecond@example.com")
  })

  test("oldest first, whatever order the table is sorted in", () => {
    // The table shows newest first; a mailing list reads forwards.
    expect(waitlistEmails([...signups].reverse())).toBe("first@example.com\nsecond@example.com")
  })

  test("an empty selection copies nothing rather than a stray newline", () => {
    expect(waitlistEmails([])).toBe("")
  })
})
