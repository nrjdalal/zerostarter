import { describe, expect, test } from "bun:test"

import { features } from "../../../../../packages/config/src/site"
import { enabled, WEB } from "../../../../stack"

const COLUMN = `document.querySelector("#nd-toc, #nd-toc-placeholder")`
const LEFT = `document.querySelector("#nd-page").getBoundingClientRect().left`

if (features.docs) {
  describe.skipIf(!enabled)("web/next/src/lib/fumadocs.tsx", () => {
    // WHY: the HTML holds the article before the right column's element, so a browser can paint the first without the second.
    test.each([1280, 1920])(
      "a docs page holds its place before its right column arrives, at %i px",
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
        await view.evaluate(`${COLUMN}.remove()`)
        expect(await view.evaluate<number>(LEFT)).toBe(loaded)
      },
    )
  })
}
