import { describe, expect, test } from "bun:test"

import { enabled, WEB, withAgent } from "../../../../../stack"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

const SHOWN = `document.body.innerText.match(/Failed to load|Something went wrong/)?.[0]`

const CHUNKS = `${WEB}/_next/static/chunks/*`

describe.skipIf(!enabled)("a dialog loaded on the first click", () => {
  test.each([
    ["Login", "/", ["Login"]],
    ["Add rule", "/console/allowlist", ["Add rule"]],
    ["Create organization", "/dashboard", ["No organization selected", "Create organization"]],
  ])(
    "%s keeps the page when its chunk fails, and opens on a later click",
    async (name, path, clicks) => {
      await withAgent(async (agent) => {
        // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
        await using view = new Bun.WebView({
          backend: { type: "chrome", url: false },
          height: 900,
          width: 1440,
        })
        await view.navigate("about:blank")
        await view.cdp("Network.enable", {})
        if (name !== "Login")
          await view.cdp("Network.setCookies", {
            cookies: [...agent.cookies].map(([key, value]) => ({ name: key, url: WEB, value })),
          })
        const find = (label: string) =>
          `[...document.querySelectorAll("button, [role=menuitem]")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`
        // WHY: a server-rendered button ignores a click until React hydrates it, which is when it gets its props key.
        const ready = (label: string) =>
          view.evaluate(
            until(
              `Object.keys(${find(label)} ?? {}).some((key) => key.startsWith("__reactProps"))`,
            ),
          )
        const open = async () => {
          for (const label of clicks) {
            await ready(label)
            await view.evaluate(`${find(label)}.click()`)
          }
        }
        await view.navigate(`${WEB}${path}`)
        await ready(clicks[0])
        await view.cdp("Network.setBlockedURLs", { urls: [CHUNKS] })
        await open()
        await view.evaluate(until(SHOWN))
        expect(await view.evaluate<string>(SHOWN)).toBe("Failed to load")
        await view.cdp("Network.setBlockedURLs", { urls: [] })
        await open()
        await view.evaluate(until(`document.querySelector("[data-slot=dialog-content]")`))
      })
    },
  )
})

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
    expect(await view.evaluate<string>(SHOWN)).toBe("Failed to load")
    await view.evaluate("window.lost = false")
    // WHY: the message shows once one chunk has failed, and a click while another still fails closes the dialog again.
    await view.evaluate(until("window.failing === 0"))
    await view.evaluate(search)
    await view.evaluate(until(`document.querySelector("[role=dialog] input")`))
  },
)
