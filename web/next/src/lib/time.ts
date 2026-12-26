// How long ago, in the reader's own words. Locale-aware through Intl rather than hand-built strings, so a non-English reader gets their own phrasing for free.
// `now` is a parameter rather than read inside, which keeps it pure and testable and stops a clock from leaking into a render.
// No seconds: anything inside a minute is "just now", so "58 sec. ago" can never render.
const UNITS: [Intl.RelativeTimeFormatUnit, number, number][] = [
  ["minute", 60 * 1000, 60],
  ["hour", 60 * 60 * 1000, 24],
  ["day", 24 * 60 * 60 * 1000, 30],
  ["month", 30 * 24 * 60 * 60 * 1000, 12],
]
const YEAR_MS = 365 * 24 * 60 * 60 * 1000

// Under a minute reads as now in either direction, which is also what keeps the seconds unit unreachable.
const JUST_NOW_MS = 60 * 1000

export const relativeTime = (value: Date | string, now: Date, locale?: string): string => {
  const then = typeof value === "string" ? new Date(value) : value
  const elapsed = now.getTime() - then.getTime()
  if (Number.isNaN(elapsed)) return ""
  if (Math.abs(elapsed) < JUST_NOW_MS) return "just now"

  // "short" over "narrow" because a table cell reading "2 min. ago" is plainer than "2m ago", and "auto" is what turns yesterday into "yesterday".
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" })
  // WHY: the smallest unit whose rounded count has not filled the next one, so an hour reads as an hour rather than sixty minutes.
  const [unit, ms] = UNITS.find(
    ([, size, limit]) => Math.round(Math.abs(elapsed) / size) < limit,
  ) ?? ["year", YEAR_MS]
  // Negative for the past, which is what RelativeTimeFormat expects.
  return format.format(-Math.round(elapsed / ms), unit)
}
