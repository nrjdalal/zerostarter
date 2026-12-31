import { describe, expect, test } from "bun:test"

import { dayAndTime, relativeTime } from "../../../../../web/next/src/lib/time"

// Fixed so the assertions describe the function rather than the moment the suite ran.
const NOW = new Date("2026-07-26T12:00:00.000Z")
const ago = (ms: number) => new Date(NOW.getTime() - ms)
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

test.each([
  ["2027-01-02T00:05:00Z", "UTC", "02 Jan 27, 00:05"],
  ["2027-01-02T12:00:00Z", "UTC", "02 Jan 27, 12:00"],
  ["2027-01-02T10:10:00Z", "Asia/Kolkata", "02 Jan 27, 15:40"],
  ["2027-09-30T18:30:00Z", "Asia/Kolkata", "01 Oct 27, 00:00"],
  ["2027-09-05T21:07:00Z", "America/New_York", "05 Sep 27, 17:07"],
])("%s in %s reads %s", (time, zone, words) => {
  expect(dayAndTime(time, zone)).toBe(words)
  expect(dayAndTime(new Date(time), zone)).toBe(words)
})

describe("relativeTime", () => {
  test("anything inside a minute reads as now, so seconds never render", () => {
    expect(relativeTime(NOW, NOW, "en")).toBe("just now")
    expect(relativeTime(ago(59 * SECOND), NOW, "en")).toBe("just now")
    expect(relativeTime(new Date(NOW.getTime() + 30 * SECOND), NOW, "en")).toBe("just now")
  })

  test("past the threshold it counts in the largest unit that still fits", () => {
    expect(relativeTime(ago(2 * MINUTE), NOW, "en")).toBe("2 min. ago")
    expect(relativeTime(ago(3 * HOUR), NOW, "en")).toBe("3 hr. ago")
    expect(relativeTime(ago(2 * DAY), NOW, "en")).toBe("2 days ago")
  })

  test("an hour reads as an hour, not as sixty minutes", () => {
    expect(relativeTime(ago(HOUR), NOW, "en")).toBe("1 hr. ago")
  })

  test("a count that rounds up to the next unit reads in that unit", () => {
    expect(relativeTime(ago(HOUR - SECOND), NOW, "en")).toBe("1 hr. ago")
    expect(relativeTime(ago(DAY - SECOND), NOW, "en")).toBe("yesterday")
    expect(relativeTime(ago(30 * DAY - SECOND), NOW, "en")).toBe("last mo.")
    expect(relativeTime(ago(364 * DAY), NOW, "en")).toBe("last yr.")
    expect(relativeTime(new Date(NOW.getTime() + HOUR - SECOND), NOW, "en")).toBe("in 1 hr.")
  })

  test("a count that rounds down stays in its own unit", () => {
    expect(relativeTime(ago(59 * MINUTE), NOW, "en")).toBe("59 min. ago")
    expect(relativeTime(ago(23 * HOUR), NOW, "en")).toBe("23 hr. ago")
    expect(relativeTime(ago(29 * DAY), NOW, "en")).toBe("29 days ago")
    expect(relativeTime(ago(11 * 30 * DAY), NOW, "en")).toBe("11 mo. ago")
  })

  test("takes the string an API sends as readily as a Date", () => {
    expect(relativeTime(ago(5 * MINUTE).toISOString(), NOW, "en")).toBe("5 min. ago")
  })

  test("says nothing rather than Invalid Date when the value is not a time", () => {
    expect(relativeTime("not a date", NOW, "en")).toBe("")
  })

  test("reads the future without inverting the wording", () => {
    expect(relativeTime(new Date(NOW.getTime() + 5 * MINUTE), NOW, "en")).toBe("in 5 min.")
  })
})
