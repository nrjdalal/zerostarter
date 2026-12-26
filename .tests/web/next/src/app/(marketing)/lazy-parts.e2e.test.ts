import { expect, test } from "bun:test"

import { enabled, WEB } from "../../../../../stack"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

const SHOWN = `document.body.innerText.match(/Can't open this|Something went wrong/)?.[0]`

test.skipIf(!enabled)(
  "the home page and the docs stay when a part they load later fails, and a later search opens",
  async () => {
    // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
    await using view = new Bun.WebView({
      backend: { type: "chrome", url: false },
      height: 900,
      width: 1440,
    })
    await view.navigate("about:blank")
    // WHY: a page's own chunks are script tags in its HTML, so a script appended later is one it loads on demand.
    await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
      source: `{
        const append = Node.prototype.appendChild
        window.failing = 0
        window.lost = true
        window.misses = {}
        Node.prototype.appendChild = function (node) {
          const { src } = node
          if (window.lost && src?.includes("/_next/static/chunks/")) {
            node.src = "/missing.js"
            window.failing++
            window.misses[src] ??= 0
            node.addEventListener("error", () => {
              window.failing--
              window.misses[src]++
            })
          }
          return append.call(this, node)
        }
      }`,
    })
    for (const path of ["/", "/docs"]) {
      await view.navigate(`${WEB}${path}`)
      // WHY: the bundler asks for a chunk twice before the import fails.
      await view.evaluate(
        until(
          "Object.keys(window.misses).length && Object.values(window.misses).every((count) => count > 1)",
        ),
      )
      await view.evaluate("new Promise((resolve) => setTimeout(resolve, 100))")
      expect(await view.evaluate(`${SHOWN} ?? "nothing"`), path).toBe("nothing")
    }
    const search = `[...document.querySelectorAll("button")].find((node) => node.textContent.startsWith("Search")).click()`
    await view.evaluate(search)
    await view.evaluate(until(SHOWN))
    expect(await view.evaluate<string>(SHOWN)).toBe("Can't open this")
    await view.evaluate("window.lost = false")
    await view.evaluate(until("window.failing === 0"))
    await view.evaluate(search)
    await view.evaluate(until(`document.querySelector("[role=dialog] input")`))
  },
)
