import { expect, test } from "bun:test"

const css = await Bun.file(
  new URL("../../../../../web/next/src/app/globals.css", import.meta.url),
).text()

test("an overlay keeps its fade and drops its scale when the visitor asks for reduced motion", () => {
  const reduce = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
  expect(reduce).toMatch(/--tw-enter-scale: 1 !important;\s*--tw-exit-scale: 1 !important;/)
})
