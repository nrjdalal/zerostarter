import { expect, test } from "bun:test"

import { join } from "pathe"

const root = join(import.meta.dir, "../../..")

test("every setup-bun step reads its Bun from packageManager, so no workflow names a version", async () => {
  const workflows = Array.from(new Bun.Glob(".github/workflows/*.yml").scanSync(root))
  expect(workflows.length).toBeGreaterThan(0)
  const pinned = []
  for (const workflow of workflows)
    if (/^\s*bun-version(-file)?\s*:/m.test(await Bun.file(join(root, workflow)).text()))
      pinned.push(workflow)
  expect(pinned).toEqual([])
})
