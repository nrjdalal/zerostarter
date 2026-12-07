import { expect, test } from "bun:test"
import { join } from "node:path"

import { Glob } from "bun"

const src = join(import.meta.dir, "../../../../../web/next/src")

test("app code copies through copyToClipboard, the one place that calls writeText", async () => {
  const offenders: string[] = []
  for await (const file of new Glob("**/*.{ts,tsx}").scan({ cwd: src })) {
    if (file === "lib/clipboard.ts" || file.startsWith("components/ui/")) continue
    if ((await Bun.file(join(src, file)).text()).includes("clipboard.writeText"))
      offenders.push(file)
  }
  expect(offenders.sort()).toEqual([])
})
