import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot(`web/next/src/${path}`)).text()

test("RouteError's title is the error page's h1", async () => {
  expect(await read("components/common/route-error.tsx")).toContain("level={1}")
})

test("RouteError renders ErrorState and recovers through retry, which fetches the page again", async () => {
  const source = await read("components/common/route-error.tsx")
  expect(source).toContain("<ErrorState")
  expect(source).toContain("onRetry={retry}")
  expect(source).not.toMatch(/\breset\b/)
  expect(source).not.toContain("<Empty")
})
