import { expect, test } from "bun:test"
import { join } from "node:path"

const root = join(import.meta.dir, "../../../..")

test("the README graph and the site graph are the same file", async () => {
  const readme = await Bun.file(join(root, ".github/assets/graph-build.svg")).text()
  const site = await Bun.file(join(root, "web/next/public/marketing/graph-build.svg")).text()
  expect(site).toBe(readme)
})
