import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { enabled, WEB, withAgent } from "../../../../../stack"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

const SHOWN = `document.body.innerText.match(/Can't open this|Can't load this page/)?.[0]`

// WHY: a page's own chunks are script tags in its HTML, so a script appended later is one it loads on demand.
const LOSE_CHUNKS = `{
  const append = Node.prototype.appendChild
  window.failing = 0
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
}`

describe.skipIf(!enabled)("a dialog loaded on the first click", () => {
  // WHY: an owner's home may have no navbar, and the not-found page shows it.
  const dialogs: [string, string, string[]][] = [["Login", "/no-such-page", ["Login"]]]
  if (features.allowlist) dialogs.push(["Add rule", "/console/allowlist", ["Add rule"]])
  if (features.organizations)
    dialogs.push([
      "Create organization",
      "/dashboard",
      ["No organization selected", "Create organization"],
    ])

  test.each(dialogs)(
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
        await view.cdp("Page.addScriptToEvaluateOnNewDocument", { source: LOSE_CHUNKS })
        await view.navigate(`${WEB}${path}`)
        await ready(clicks[0])
        await view.evaluate("window.lost = true")
        await open()
        await view.evaluate(until(SHOWN))
        expect(await view.evaluate<string>(SHOWN)).toBe("Can't open this")
        await view.evaluate("window.lost = false")
        // WHY: the message shows once one chunk has failed, and a click while another still fails closes the dialog again.
        await view.evaluate(until("window.failing === 0"))
        await open()
        await view.evaluate(until(`document.querySelector("[data-slot=dialog-content]")`))
      })
    },
  )
})

test.skipIf(!enabled)(
  "a refused sign-in shows its words, and a lost file leaves the page as it is",
  async () => {
    // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
    await using view = new Bun.WebView({ backend: { type: "chrome", url: false } })
    const address = `${WEB}/no-such-page?error=state_mismatch`
    await view.navigate(address)
    await view.evaluate(until(`document.body.innerText.includes("That sign-in has ended.")`))
    await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
      source: `${LOSE_CHUNKS}; window.lost = true`,
    })
    await view.navigate(address)
    await view.evaluate(until("window.failing === 0 && Object.keys(window.misses).length"))
    await view.evaluate("new Promise((resolve) => setTimeout(resolve, 500))")
    expect(await view.evaluate<string>("document.body.innerText")).toContain("Login")
    expect(await view.evaluate<string | null>(`${SHOWN} ?? null`)).toBeNull()
  },
)
