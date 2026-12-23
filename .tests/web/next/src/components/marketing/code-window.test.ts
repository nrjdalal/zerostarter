import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("the code window copies through CopyButton, with no copy state of its own", async () => {
  const source = await Bun.file(
    fromRoot("web/next/src/components/marketing/code-window.tsx"),
  ).text()
  expect(source).toContain('from "@/components/common/copy-button"')
  expect(source).toContain("<CopyButton")
  expect(source).not.toContain("useState")
  expect(source).not.toContain("useEffect")
  expect(source).not.toContain("copyToClipboard")
})
