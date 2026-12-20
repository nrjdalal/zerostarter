import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/components/common/foresight-link.tsx")).text()

test("a ForesightLink turns the built-in prefetch off and prefetches on a prediction", () => {
  expect(source).toContain("prefetch={false}")
  expect(source).toContain("useForesight<HTMLAnchorElement>")
  expect(source).toContain("router.prefetch(href)")
})
