import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/app/(marketing)/page.tsx", import.meta.url),
).text()

test("the landing page's /docs links opt out of prefetch", () => {
  const links = source.match(/<Link\b[^<]*?href="\/docs"[^>]*>/g) ?? []
  expect(links.length).toBe(2)
  for (const link of links) expect(link).toContain("prefetch={false}")
})
