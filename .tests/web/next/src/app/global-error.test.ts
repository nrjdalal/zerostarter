import { expect, mock, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))
const real = await import(web.resolve("next/font/local"))
// WHY: Next's build replaces the font loader, and outside a build it throws
mock.module(web.resolve("next/font/local"), () => ({
  ...real,
  default: ({ variable }: { variable: string }) => ({ variable }),
}))
const { default: GlobalError } = await import("../../../../../web/next/src/app/global-error")
const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

const page = renderToStaticMarkup(
  createElement(GlobalError, { error: new Error("boom"), retry: () => {} }),
)

test("the page for a crash of the whole app loads the app's own fonts", () => {
  expect(page).toMatch(/^<html[^>]* class="--font-/)
})

test("the page for a crash of the whole app takes the theme the person chose", () => {
  expect(page).toContain("prefers-color-scheme: dark")
  expect(page).toContain("Something went wrong")
})
