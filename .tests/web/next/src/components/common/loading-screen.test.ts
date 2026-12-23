import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { LoadingScreen } from "../../../../../../web/next/src/components/common/loading-screen"
import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))
const { site } = await import(web.resolve("@packages/config/site"))
const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

const render = (logo?: string): string => {
  Object.assign(site, { logo })
  return renderToStaticMarkup(createElement(LoadingScreen))
}
const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .trim()
    .split(/ {2,}/)
const { logo } = site

afterAll(() => {
  Object.assign(site, { logo })
})

test("the loading screen draws the logo that site.ts names, and the project's name while it names none", () => {
  expect(render("/logo.svg")).toContain("background-image:url(/logo.svg)")
  expect(words(render("/logo.svg"))).toEqual(["Loading"])
  const name = renderToStaticMarkup(site.name)
  expect(words(render())).toEqual(["Loading", name, name])
})

test("a screen reader hears Loading alone, and the drawing stays hidden for its first 300 ms", () => {
  for (const html of [render("/logo.svg"), render()]) {
    const [heard, drawing] = html.split('<div aria-hidden="true"')
    expect(heard).toBe('<div role="status"><span class="sr-only">Loading</span>')
    const classes = drawing.match(/^ class="([^"]*)"/)?.[1].split(" ")
    expect(classes).toEqual(
      expect.arrayContaining(["animate-in", "delay-300", "fade-in", "fill-mode-backwards"]),
    )
  }
})
