import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../../../../stack"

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
    // WHY: the page's own chunks are script tags in its HTML, so a script appended later is one it loads on demand.
    await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
      source: `{
        const append = Node.prototype.appendChild
        window.missed = 0
        Node.prototype.appendChild = function (node) {
          if (node.src?.includes("/_next/static/chunks/")) {
            node.src = "/missing.js"
            window.missed++
          }
          return append.call(this, node)
        }
      }`,
    })
    await view.navigate(WEB)
    // WHY: the bundler asks for a failed chunk once more, up to 600 ms later, before the import rejects.
    await Bun.sleep(1500)
    expect(await view.evaluate<number>("window.missed")).toBeGreaterThan(0)
    expect(await view.evaluate<string>("document.body.innerText")).not.toContain(
      "Something went wrong",
    )
  })
})
