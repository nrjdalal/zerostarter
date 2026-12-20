import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/app/(marketing)/page.tsx", import.meta.url),
).text()

test("the landing page's /docs links predict their prefetch with a ForesightLink", () => {
  const links = source.match(/<ForesightLink\b[^<]*?href=\{"\/docs" as Route\}[^>]*>/g) ?? []
  expect(links.length).toBe(2)
  expect(source).not.toMatch(/<Link\b/)
})

test("the hero's GitHub link is an outline buttonVariants link, with no ! overrides", () => {
  const actions = source.slice(
    source.indexOf("const PrimaryActions"),
    source.indexOf("</div>", source.indexOf("const PrimaryActions")),
  )
  expect(actions).toContain('buttonVariants({ size: "lg", variant: "outline" })')
  expect(actions).not.toMatch(/[\w\])]!(?=[\s"])/)
  expect(actions).not.toContain("size-5")
})
