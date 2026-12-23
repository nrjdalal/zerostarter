import { expect, test } from "bun:test"
import { createRequire } from "node:module"

import { site } from "../../../../../../packages/config/src/site"
import { LoadingScreen } from "../../../../../../web/next/src/components/common/loading-screen"
import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))
const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

const html = renderToStaticMarkup(createElement(LoadingScreen))
const name = renderToStaticMarkup(site.name)
const text = html.replace(/<[^>]+>/g, " ")

test("the loading screen shows the project's own name, and gives a refused visitor no word for the area behind the gate", () => {
  expect(text).toContain(name)
  expect(text.replaceAll(name, "")).not.toMatch(/admin|console|dashboard/i)
})

test("a screen reader hears Loading once and nothing of what the screen draws", () => {
  expect(html).toContain('role="status"')
  const heard = html.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/g, "")
  expect(heard.replace(/<[^>]+>/g, " ").trim()).toBe("Loading")
})

test("the screen stays hidden for its first 300 ms, so a fast load shows no flash", () => {
  for (const name of ["animate-in", "fade-in", "delay-300", "fill-mode-backwards"]) {
    expect(html).toMatch(new RegExp(`role="status" class="[^"]*\\b${name}\\b`))
  }
})
