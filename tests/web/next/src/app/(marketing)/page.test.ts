import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/app/(marketing)/page.tsx", import.meta.url),
).text()

test("the landing page's /docs links predict their prefetch with a LinkForesight", () => {
  const links = source.match(/<LinkForesight\b[^<]*?href="\/docs"[^>]*>/g) ?? []
  expect(links.length).toBe(2)
  expect(source).not.toMatch(/<Link\b/)
})
