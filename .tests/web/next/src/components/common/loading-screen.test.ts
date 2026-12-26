import { expect, mock, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))
const real = await import(web.resolve("@packages/config/site"))
const site = { ...real.site }
mock.module(web.resolve("@packages/config/site"), () => ({ ...real, site }))
const { LoadingScreen } =
  await import("../../../../../../web/next/src/components/common/loading-screen")
const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

const render = (logo?: string): string => {
  Object.assign(site, { logo })
  return renderToStaticMarkup(createElement(LoadingScreen))
}
const words = (html: string) =>
  html
    .replace(/<style>.*?<\/style>|<[^>]+>/g, " ")
    .trim()
    .split(/ {2,}/)

test("the loading screen draws the logo that site.ts names, and the project's name while it names none", () => {
  expect(render("/logo.svg")).toContain("background:url('/logo.svg')")
  expect(words(render("/logo.svg"))).toEqual(["Loading"])
  for (const html of [render(), render("")]) {
    expect(words(html)).toEqual(["Loading", renderToStaticMarkup(site.name)])
  }
})

test("a screen reader hears Loading alone, and the screen stays hidden for its first 400 ms", () => {
  for (const html of [render("/logo.svg"), render()]) {
    expect(words(html.replace(/<span aria-hidden="true".*?<\/span>/, ""))).toEqual(["Loading"])
    expect(html).toMatch(/^<div id="loading" role="status"/)
    expect(html).toContain("animation:load-in 0s .4s both}")
    expect(html).toContain("no-preference){#loading{animation:load-in 1.8s .4s ease-in-out both,")
    expect(html).toContain("@keyframes load-in{0%{opacity:0;")
  }
})
