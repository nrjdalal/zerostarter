import { afterAll, expect, test } from "bun:test"

import { web } from "../../../../../root"

const { createElement } = await import(web.resolve("react"))
const { renderToString } = await import(web.resolve("react-dom/server"))
const { LocalTime } = await import("../../../../../../web/next/src/components/common/local-time")
const { dayAndTime } = await import("../../../../../../web/next/src/lib/time")

const { TZ } = process.env
afterAll(() => {
  process.env.TZ = TZ
})

// WHY: the script runs here on its own text, as a browser runs it, so both ways to draw are held to the same letters.
test.each([
  ["2027-01-02T00:05:00.000Z", "UTC", "02 Jan 27, 00:05 UTC", "02 Jan 27, 00:05"],
  ["2027-01-02T12:00:00.000Z", "UTC", "02 Jan 27, 12:00 UTC", "02 Jan 27, 12:00"],
  ["2027-01-02T10:10:00.000Z", "Asia/Kolkata", "02 Jan 27, 10:10 UTC", "02 Jan 27, 15:40"],
  ["2027-09-05T18:35:00.000Z", "Asia/Kolkata", "05 Sep 27, 18:35 UTC", "06 Sep 27, 00:05"],
])(
  "%s in %s: the page brings UTC, and its script and the browser write the same",
  (time, zone, brings, reads) => {
    process.env.TZ = zone
    const html = renderToString(createElement(LocalTime, { value: time }))
    const [, at, words, script] = html.match(
      /dateTime="([^"]*)">([^<]*)<script>([^]*)<\/script><\/time>$/,
    )
    expect([at, words]).toEqual([time, brings])
    const parentNode = { dateTime: at, textContent: words }
    new Function("document", script)({ currentScript: { parentNode } })
    expect(parentNode.textContent).toBe(reads)
    expect(dayAndTime(time)).toBe(reads)
  },
)
