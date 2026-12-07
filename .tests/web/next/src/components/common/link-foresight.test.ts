import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/link-foresight.tsx", import.meta.url),
).text()

test("a LinkForesight turns the built-in prefetch off and prefetches on a prediction", () => {
  expect(source).toContain("prefetch={false}")
  expect(source).toContain("useForesight<HTMLAnchorElement>")
  expect(source).toContain("router.prefetch(href)")
})
