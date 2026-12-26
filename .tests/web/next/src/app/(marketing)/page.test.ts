import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/app/(marketing)/page.tsx")).text()

test("the landing page's /docs links predict their prefetch with a ForesightLink", () => {
  const links = source.match(/<ForesightLink\b[^<]*?href=\{"\/docs" as Route\}[^>]*>/g) ?? []
  expect(links.length).toBe(2)
  expect(source).not.toMatch(/<Link\b/)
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
