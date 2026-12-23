import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/app/(marketing)/page.tsx")).text()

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

test("each marketing page renders its own Navbar, and the /hire link predicts its prefetch", async () => {
  const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()
  for (const [path, tag] of [
    ["hire/page.tsx", '<Navbar active="/hire" />'],
    ["page.tsx", "<Navbar />"],
    ["resume/page.tsx", "<Navbar />"],
  ])
    expect(await read(`app/(marketing)/${path}`)).toContain(tag!)
  const links = (await read("components/common/navbar.tsx")).split("\n")
  expect(links.find((line) => line.includes('href: "/hire"'))).toContain("predict: true")
})
