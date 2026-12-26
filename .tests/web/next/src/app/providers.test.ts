import { expect, test } from "bun:test"

import { fromRoot } from "../../../../root"

test("the query-state adapter wraps every page, so a table can read its state from the URL", async () => {
  const providers = await Bun.file(fromRoot("web/next/src/app/providers.tsx")).text()
  expect(providers).toContain("<NuqsAdapter>{children}</NuqsAdapter>")
})
