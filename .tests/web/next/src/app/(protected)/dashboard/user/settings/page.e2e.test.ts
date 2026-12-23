import { describe, expect, test } from "bun:test"

import { AGENT_EMAIL, Client, enabled, WEB, withAgent } from "../../../../../../../../stack"

const PATH = "/dashboard/user/settings"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => {
    const found = ${condition}
    if (found) resolve(true)
    else requestAnimationFrame(read)
  }
  read()
})`

const button = (text: string) =>
  `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("${text}"))`

describe.skipIf(!enabled)("web/next/src/app/(protected)/dashboard/user/settings/page.tsx", () => {
  test("a made-up session cookie gets none of the page", async () => {
    const visitor = new Client(WEB)
    visitor.cookies.set("better-auth.session_token", "made-up")
    const html = await (await visitor.fetch(PATH)).text()
    expect(html).toContain("NEXT_REDIRECT;replace;/;307;")
    expect(html).not.toContain("Settings</h1>")
  })

  test("the menu opens the page, and a new name reaches the sidebar with no reload", async () => {
    await withAgent(async (agent) => {
      // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
      await using view = new Bun.WebView({
        backend: { type: "chrome", url: false },
        height: 900,
        width: 1440,
      })
      await view.navigate("about:blank")
      await view.cdp("Network.setCookies", {
        cookies: [...agent.cookies].map(([name, value]) => ({ name, url: WEB, value })),
      })
      await view.navigate(`${WEB}/dashboard`)
      await view.evaluate(until(button(AGENT_EMAIL)))
      // WHY: the button is painted before React hydrates it, so the press repeats until the menu opens.
      await view.evaluate(
        until(`document.querySelector('[role="menu"]') ?? void ${button(AGENT_EMAIL)}.click()`),
      )
      await view.evaluate(`window.sameLoad = true`)
      await view.evaluate(`document.querySelector('[role="menu"] a[href="${PATH}"]').click()`)
      await view.evaluate(until(`document.querySelector("form input[name=name]")`))
      expect(await view.evaluate<string>(`document.querySelector("main").innerText`)).toContain(
        AGENT_EMAIL,
      )
      await view.evaluate(`(() => {
        const input = document.querySelector("form input[name=name]")
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Renamed Agent")
        input.dispatchEvent(new Event("input", { bubbles: true }))
        input.form.requestSubmit()
      })()`)
      await view.evaluate(until(`${button(AGENT_EMAIL)}?.textContent.includes("Renamed Agent")`))
      expect(await view.evaluate<boolean>(`window.sameLoad`)).toBe(true)
    })
  })
})
