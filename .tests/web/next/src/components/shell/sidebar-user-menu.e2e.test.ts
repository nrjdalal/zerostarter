import { expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { AGENT_EMAIL, dev, enabled, WEB, withAgent } from "../../../../../stack"
import { hydrated, openView } from "../../../../../view"

const SHEET = `document.querySelector("[data-mobile=true]")`
const TRIGGER = `document.querySelector("[data-sidebar=trigger]")`

const find = (label: string) =>
  `[...document.querySelectorAll("button, [role=menuitem]")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`

test.skipIf(!enabled)(
  "on a phone, the brand and the menu's links open their page and close the sidebar, also for the way back",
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

      for (const [label, path] of [
        ["Console", "/console"],
        ["Home", "/"],
      ] as const) {
        await click(TRIGGER)
        await click(find(AGENT_EMAIL))
        await click(find(label))
        expect(await comes(`location.pathname === "${path}"`)).toBe(true)
        await view.evaluate("history.back()")
        // WHY: the page that was left stays in the document, hidden, and comes back as it was.
        expect(
          await comes(`location.pathname === "/dashboard" && ${TRIGGER}?.checkVisibility()`),
        ).toBe(true)
        expect(await comes(`!${SHEET}?.checkVisibility()`)).toBe(true)
      }
    })
  },
)

if (features.docs) {
  test.skipIf(!enabled || dev)("a page opened with Back after a log out loads again", async () => {
    await withAgent(async (agent) => {
      await using view = await openView({ client: agent })
      // WHY: a read that is under way while the page changes is lost, so each one is asked again.
      const comes = async (condition: string) => {
        while (!(await view.evaluate<boolean>(`!!(${condition})`).catch(() => false)))
          await Bun.sleep(50)
      }
      // WHY: the browser may keep a visit that starts on the docs, and a page that it kept still says "navigate". At times it keeps none and asks the server, which is right too.
      await view.navigate(`${WEB}/docs`)
      for (const node of [
        `document.querySelector("a[href='/dashboard']")`,
        find(AGENT_EMAIL),
        find("Log out"),
      ]) {
        await view.evaluate(hydrated(node))
        await view.evaluate(`${node}.click()`)
      }
      await comes(`location.pathname === "/" && document.readyState === "complete"`)
      await view.evaluate("history.back()").catch(() => {})
      await comes(`performance.getEntriesByType("navigation")[0].type !== "navigate"`)
    })
  })
}
