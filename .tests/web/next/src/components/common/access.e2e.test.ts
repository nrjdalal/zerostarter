import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { dev, enabled, WEB, withAgent } from "../../../../../stack"
import { hydrated, LOSE_CHUNKS, openView, SHOWN, until } from "../../../../../view"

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
        await using view = await openView(name === "Login" ? {} : { client: agent })
        const find = (label: string) =>
          `[...document.querySelectorAll("button, [role=menuitem]")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`
        const ready = (label: string) => view.evaluate(hydrated(find(label)))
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
    await using view = await openView()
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

if (features.docs) {
  // WHY: Chrome loads a page of next dev, and a not-found page, again on Back, so this needs a build and a page that exists.
  test.skipIf(!enabled || dev)(
    "Back from the provider frees the sign-in button that was pressed",
    async () => {
      await using view = await openView()
      // WHY: a stack may have no provider, and none is ever called, so the page answers its own two requests.
      await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
        source: `{
      const { fetch } = window
      window.fetch = async (input, init) => {
        const { pathname } = new URL(input.url ?? input, location.href)
        if (pathname.endsWith("/auth/providers")) return Response.json({ data: { providers: ["github"] } })
        if (pathname.endsWith("/sign-in/social")) return Response.json({ redirect: true, url: "/robots.txt" })
        return fetch(input, init)
      }
      addEventListener("pageshow", (event) => (window.restored = event.persisted))
    }`,
      })
      const find = (label: string) =>
        `[...document.querySelectorAll("button")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`
      await view.navigate(`${WEB}/docs`)
      for (const label of ["Login", "Continue with GitHub"]) {
        await view.evaluate(hydrated(find(label)))
        await view.evaluate(`${find(label)}.click()`)
      }
      // WHY: a read that is under way while the page changes is lost, so each one is asked again.
      const comes = async (condition: string) => {
        while (!(await view.evaluate<boolean>(`!!(${condition})`).catch(() => false)))
          await Bun.sleep(50)
      }
      await comes(`location.pathname === "/robots.txt" && document.readyState === "complete"`)
      await view.evaluate("history.back()").catch(() => {})
      // WHY: a page loaded again says so in its navigation, and a restored one keeps its first.
      await comes(
        `window.restored || performance.getEntriesByType("navigation")[0].type === "back_forward"`,
      )
      expect(await view.evaluate<boolean>("window.restored")).toBe(true)
      await comes(`!${find("Continue with GitHub")}.querySelector("[data-slot=spinner]")`)
    },
  )
}
