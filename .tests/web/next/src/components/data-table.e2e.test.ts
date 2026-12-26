import { expect, test } from "bun:test"

import { enabled, WEB, withAgent } from "../../../../stack"

test.skipIf(!enabled)(
  "on a phone, the Menu button is clear of a long table's Try again button",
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
      await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
        source: `{
          const send = window.fetch
          window.fetch = async (input, init) => {
            const url = String(input.url ?? input)
            if (!url.includes("/admin/users")) return send(input, init)
            if (!/[?&]page=1(&|$)/.test(url)) return Response.json({}, { status: 500 })
            const { data } = await (await send(input, init)).json()
            const users = Array.from({ length: 25 }, (_, i) => ({ ...data.users[0], id: String(i) }))
            return Response.json({ data: { ...data, hasNextPage: true, total: 50, users } })
          }
        }`,
      })
      await view.navigate(`${WEB}/console/users`)
      const clear = await view.evaluate<boolean>(`new Promise((resolve) => {
        const find = (text) => [...document.querySelectorAll("button")].find((node) => node.textContent.startsWith(text) && node.getClientRects().length)
        const read = () => {
          const table = document.querySelector("[role=region]:has([role=table])")
          if (table) table.scrollTop = table.scrollHeight
          const [button, menu] = [find("Try again"), find("Menu")]
          if (!button || !menu) return requestAnimationFrame(read)
          requestAnimationFrame(() => {
            table.scrollTop = table.scrollHeight
            const [a, b] = [button.getBoundingClientRect(), menu.getBoundingClientRect()]
            resolve(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)
          })
        }
        read()
      })`)
      expect(clear).toBe(true)
    })
  },
)
