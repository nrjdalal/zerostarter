import { expect, test } from "bun:test"

import { AGENT_EMAIL, enabled, WEB, withAgent } from "../../../../../stack"

const SHEET = `document.querySelector("[data-mobile=true]")`
const TRIGGER = `document.querySelector("[data-sidebar=trigger]")`

const find = (label: string) =>
  `[...document.querySelectorAll("button, [role=menuitem]")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`

test.skipIf(!enabled)(
  "on a phone, Settings and the brand open their page and close the sidebar",
  async () => {
    await withAgent(async (agent) => {
      // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
      await using view = new Bun.WebView({
        backend: { type: "chrome", url: false },
        height: 844,
        width: 390,
      })
      await view.navigate("about:blank")
      await view.cdp("Network.enable", {})
      await view.cdp("Network.setCookies", {
        cookies: [...agent.cookies].map(([name, value]) => ({ name, url: WEB, value })),
      })
      const comes = (condition: string) =>
        view.evaluate<boolean>(`new Promise((resolve) => {
          const end = performance.now() + 5000
          const read = () => {
            if (${condition}) return resolve(true)
            if (performance.now() > end) return resolve(false)
            requestAnimationFrame(read)
          }
          read()
        })`)
      const click = async (node: string) => {
        expect(await comes(node)).toBe(true)
        await view.evaluate(`${node}.click()`)
      }

      await view.navigate(`${WEB}/dashboard`)
      // WHY: a click before React hydrates the page is lost, and hydration is what replaces the laptop's sidebar with the phone's closed one.
      expect(await comes(`${TRIGGER} && !document.querySelector("[data-slot=sidebar]")`)).toBe(true)

      await click(TRIGGER)
      await click(find(AGENT_EMAIL))
      await click(find("Settings"))
      expect(await comes(`location.pathname === "/dashboard/user/settings"`)).toBe(true)
      expect(await comes(`!${SHEET}`)).toBe(true)

      await click(TRIGGER)
      await click(`document.querySelector("[data-mobile=true] [data-sidebar=header] a")`)
      expect(await comes(`location.pathname === "/dashboard"`)).toBe(true)
      expect(await comes(`!${SHEET}`)).toBe(true)
    })
  },
)
