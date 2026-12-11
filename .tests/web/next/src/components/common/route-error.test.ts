import { expect, test } from "bun:test"

const read = (path: string) =>
  Bun.file(new URL(`../../../../../../web/next/src/${path}`, import.meta.url)).text()

test("ErrorState holds the one error body: the title as the page's h1, and Try again with its icon", async () => {
  const source = await read("components/common/error-state.tsx")
  expect(source).toContain("export const ErrorState = ({")
  expect(source).toContain('<EmptyTitle role="heading" aria-level={1}>')
  expect(source).toContain("<RiRefreshLine />\n")
  expect(source).toContain("Try again")
})

test("RouteError renders ErrorState and recovers through retry, which fetches the page again", async () => {
  const source = await read("components/common/route-error.tsx")
  expect(source).toContain("<ErrorState")
  expect(source).toContain("onRetry={retry}")
  expect(source).not.toMatch(/\breset\b/)
  expect(source).not.toContain("<Empty")
})

test("every error boundary hands RouteError retry, not reset", async () => {
  for (const path of [
    "app/error.tsx",
    "app/global-error.tsx",
    "app/(protected)/error.tsx",
    "app/(console)/console/error.tsx",
  ]) {
    const source = await read(path)
    expect(source).toContain("retry: () => void")
    expect(source).not.toMatch(/\breset\b/)
  }
})
