import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { enabled, WEB, withAgent } from "../../../../../stack"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

const SHOWN = `document.body.innerText.match(/Failed to load|Something went wrong/)?.[0]`

const CHUNKS = `${WEB}/_next/static/chunks/*`

describe.skipIf(!enabled)("a dialog loaded on the first click", () => {
  const dialogs: [string, string, string[]][] = [["Login", "/", ["Login"]]]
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
