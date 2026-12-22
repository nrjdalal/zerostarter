import { describe, expect, test } from "bun:test"

import { Client, enabled, LOSE_LATE_CHUNKS, MISSED_TWICE, until, WEB } from "../../../../../stack"

// The landing page in web/next/src/app/(marketing)/page.tsx on a running stack: it renders as HTML with a title. Markup changes with every design pass, so this asserts status and content type, not the page.

describe.skipIf(!enabled)("web/next/src/app/(marketing)/page.tsx", () => {
  test("the landing page renders", async () => {
    const response = await new Client(WEB).fetch("/")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/html")
    expect(await response.text()).toContain("<title>")
  })

  test("the landing page stays when the chunks it asks for after hydration fail", async () => {
    // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
    await using view = new Bun.WebView({ backend: { type: "chrome", url: false } })
    await view.navigate("about:blank")
    await view.cdp("Page.addScriptToEvaluateOnNewDocument", { source: LOSE_LATE_CHUNKS })
    await view.navigate(WEB)
    await view.evaluate(until(MISSED_TWICE))
    await view.evaluate("new Promise((resolve) => setTimeout(resolve, 100))")
    expect(await view.evaluate<string>("document.body.innerText")).not.toContain(
      "Something went wrong",
    )
  })
})
