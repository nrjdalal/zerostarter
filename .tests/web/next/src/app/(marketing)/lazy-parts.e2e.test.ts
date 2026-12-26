import { expect, test } from "bun:test"

import { enabled, WEB } from "../../../../../stack"
import { LOSE_CHUNKS, openView, SHOWN, until } from "../../../../../view"

test.skipIf(!enabled)(
  "the home page and the docs stay when a part they load later fails, and a later search opens",
  async () => {
    await using view = await openView()
    await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
      source: `${LOSE_CHUNKS}; window.lost = true`,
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
