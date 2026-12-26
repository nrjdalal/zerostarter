import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("each marketing page renders its own Navbar", async () => {
  for (const [path, tag] of [
    ["hire/page.tsx", '<Navbar active="/hire" />'],
    ["page.tsx", "<Navbar />"],
    ["resume/page.tsx", "<Navbar />"],
  ])
    expect(await Bun.file(fromRoot("web/next/src/app/(marketing)", path!)).text()).toContain(tag!)
})
