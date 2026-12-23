import { expect, test } from "bun:test"

import { join } from "pathe"

import { scan } from "../../../../glob"
import { fromRoot } from "../../../../root"

const src = fromRoot("web/next/src")

test("app code copies through copyToClipboard, the one place that calls writeText", async () => {
  const offenders: string[] = []
  for await (const file of scan("**/*.{ts,tsx}", src)) {
    if (file === "lib/clipboard.ts" || file.startsWith("components/ui/")) continue
    if ((await Bun.file(join(src, file)).text()).includes("writeText")) offenders.push(file)
  }
  expect(offenders.sort()).toEqual([])
})
