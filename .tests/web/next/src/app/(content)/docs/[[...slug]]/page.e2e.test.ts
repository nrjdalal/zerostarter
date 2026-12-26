import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../../../../stack"

const COLUMN = `document.querySelector("#nd-toc, #nd-toc-placeholder")`
const LEFT = `document.querySelector("#nd-page").getBoundingClientRect().left`

if (features.docs) {
  describe.skipIf(!enabled)("web/next/src/app/(content)/docs/[[...slug]]/page.tsx", () => {
    const visitor = new Client(WEB)

    test("the docs index renders", async () => {
      const response = await visitor.fetch("/docs")
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toContain("text/html")
    })

    test("an unknown docs slug is not found", async () => {
      const response = await visitor.fetch("/docs/nothing-here")
      expect(response.status).toBe(404)
    })

    // WHY: the HTML holds the article before the right column's element, so a browser can paint the article with nothing after it.
    test.each([1280, 1920])(
      "the article holds its place while nothing after it has arrived, at %i px",
      async (width) => {
        // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
        await using view = new Bun.WebView({
          backend: { type: "chrome", url: false },
          height: 900,
          width,
        })
        await view.navigate(`${WEB}/docs`)
        await view.evaluate(`new Promise((resolve) => {
          const read = () => (${COLUMN} ? resolve(true) : requestAnimationFrame(read))
          read()
        })`)
        const loaded = await view.evaluate<number>(LEFT)
        await view.evaluate(`(() => {
          const article = document.querySelector("#nd-docs-layout > :has(#nd-page)")
          while (article.nextSibling) article.nextSibling.remove()
        })()`)
        expect(await view.evaluate<number>(LEFT)).toBe(loaded)
      },
    )
  })
}
