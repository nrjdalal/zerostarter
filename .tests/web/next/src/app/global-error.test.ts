import { expect, mock, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))
// WHY: the real module is an empty file that Next's build fills in, and Bun adds no export to a module it has loaded
const emptyModule = {}
mock.module(web.resolve("next/font/local"), () => ({
  ...emptyModule,
  default: ({ variable }: { variable: string }) => ({ variable }),
}))
const { default: GlobalError } = await import("../../../../../web/next/src/app/global-error")
const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

const page = renderToStaticMarkup(
  createElement(GlobalError, { error: new Error("boom"), retry: () => {} }),
)

test("the page for a crash of the whole app loads the app's own fonts", () => {
  expect(page).toMatch(/^<html[^>]* class="--font-dm-sans --font-jetbrains-mono /)
})

test("the page for a crash of the whole app takes the theme the person chose", () => {
  expect(page).toContain('("class","theme","system"')
  expect(page).toContain("Something went wrong")
})
