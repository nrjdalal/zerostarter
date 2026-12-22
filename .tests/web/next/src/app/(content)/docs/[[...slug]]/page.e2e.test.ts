import { describe, expect, test } from "bun:test"

import {
  Client,
  enabled,
  LOSE_LATE_CHUNKS,
  MISSED_TWICE,
  until,
  WEB,
} from "../../../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/(content)/docs/[[...slug]]/page.tsx", () => {
  const visitor = new Client(WEB)

  test("the docs index and a page render", async () => {
    for (const path of ["/docs", "/docs/getting-started/scripts"]) {
      const response = await visitor.fetch(path)
      expect(response.status, path).toBe(200)
      expect(response.headers.get("content-type"), path).toContain("text/html")
    }
  })

  test("the docs stay when the search dialog fails to load, and a later search opens it", async () => {
    // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
    await using view = new Bun.WebView({
      backend: { type: "chrome", url: false },
      height: 900,
      width: 1440,
    })
    await view.navigate("about:blank")
    await view.cdp("Page.addScriptToEvaluateOnNewDocument", { source: LOSE_LATE_CHUNKS })
    await view.navigate(`${WEB}/docs`)
    await view.evaluate(until(MISSED_TWICE))
    const search = `[...document.querySelectorAll("button")].find((node) => node.textContent.startsWith("Search")).click()`
    const shown = `document.body.innerText.match(/Failed to load|Something went wrong/)?.[0]`
    await view.evaluate("new Promise((resolve) => setTimeout(resolve, 100))")
    expect(await view.evaluate(`${shown} ?? "nothing"`)).toBe("nothing")
    await view.evaluate(search)
    await view.evaluate(until(shown))
    expect(await view.evaluate<string>(shown)).toBe("Failed to load")
    await view.evaluate("window.lost = false")
    await view.evaluate(search)
    await view.evaluate(until(`document.querySelector("[role=dialog] input")`))
  })

  test("an unknown docs slug is not found", async () => {
    const response = await visitor.fetch("/docs/nothing-here")
    expect(response.status).toBe(404)
  })
})
