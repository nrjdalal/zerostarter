import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const landing = await Bun.file(fromRoot("web/next/src/app/(marketing)/page.tsx")).text()

test("the landing page links to the docs twice", () => {
  expect(landing.match(/href=\{"\/docs" as Route\}/g)?.length).toBe(2)
})

test("the landing page links to GitHub", () => {
  expect(landing).toContain("href={site.social.github}")
})

test("the navbar links to the hire page", async () => {
  const navbar = await Bun.file(fromRoot("web/next/src/components/common/navbar.tsx")).text()
  expect(navbar).toContain('href: "/hire"')
})

test("each marketing page renders its own Navbar", async () => {
  for (const [path, tag] of [
    ["hire/page.tsx", '<Navbar active="/hire" />'],
    ["page.tsx", "<Navbar />"],
    ["resume/page.tsx", "<Navbar />"],
  ])
    expect(await Bun.file(fromRoot("web/next/src/app/(marketing)", path!)).text()).toContain(tag!)
})
