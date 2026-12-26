import { expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { enabled, signInAsAgent, signOut, WEB, withAgent } from "../../../../../stack"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

const find = (label: string) =>
  `[...document.querySelectorAll("button, [role=menuitem]")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`

// WHY: it holds no text while the switcher loads, so only a name counts.
const NAME = `document.querySelector("[data-slot=dropdown-menu-trigger] .font-medium")?.textContent`

const CLOSE = `document.querySelector("[data-slot=toast-close]")`

if (features.organizations) {
  test.skipIf(!enabled)(
    "on a phone, a refused switch and a refused create each show a toast above what is open, and closing it leaves that open",
    async () => {
      // WHY: a create makes the organization active in its own session, and the switcher lists only the others, so the page opens in a later session.
      const maker = await signInAsAgent()
      const { body: org } = await maker.send<{ id: string }>(
        "POST",
        "/api/auth/organization/create",
        { name: "Toast Acme", slug: `toast-acme-${crypto.randomUUID().slice(0, 8)}` },
      )
      await signOut(maker)
      await withAgent(async (agent) => {
        try {
          // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
          await using view = new Bun.WebView({
            backend: { type: "chrome", url: false },
            height: 844,
            width: 390,
          })
          await view.navigate("about:blank")
          await view.cdp("Network.enable", {})
          await view.cdp("Network.setCookies", {
            cookies: [...agent.cookies].map(([key, value]) => ({ name: key, url: WEB, value })),
          })
          await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
            source: `{
            const send = window.fetch
            window.fetch = (input, init) =>
              /organization\\/(create|set-active)$/.test(input.url ?? input)
                ? new Promise((resolve) => setTimeout(resolve, 100)).then(() => Response.json({ message: "The organization was not created. Try again." }, { status: 500 }))
                : send(input, init)
          }`,
          })
          const click = async (node: string) => {
            await view.evaluate(until(node))
            await view.evaluate(`${node}.click()`)
          }
          const readToast = async (title: string) => {
            await view.evaluate(
              until(
                `document.querySelector("[data-slot=toast]")?.textContent.includes(${JSON.stringify(title)})`,
              ),
            )
            // WHY: a toast slides in from below the page, so its close button is read once that slide has ended.
            await view.evaluate(
              `Promise.allSettled(document.querySelector("[data-slot=toast]").getAnimations().map((animation) => animation.finished))`,
            )
            const onTop = await view.evaluate<boolean>(`(() => {
            const { height, left, top, width } = ${CLOSE}.getBoundingClientRect()
            return ${CLOSE}.contains(document.elementFromPoint(left + width / 2, top + height / 2))
          })()`)
            await click(CLOSE)
            await view.evaluate(until(`!document.querySelector("[data-slot=toast]")`))
            return onTop
          }

          await view.navigate(`${WEB}/dashboard`)
          // WHY: a click before React hydrates the page is lost, and hydration is what replaces the laptop's sidebar with the phone's closed one.
          const trigger = `document.querySelector("[data-sidebar=trigger]")`
          await view.evaluate(until(`${trigger} && !document.querySelector("[data-slot=sidebar]")`))
          await click(trigger)
          await click(find("No organization selected"))
          await click(find("Toast Acme"))
          expect(await readToast("Can't switch organization. Try again.")).toBe(true)
          expect(await view.evaluate<string>("document.cookie")).not.toContain("last-active-org")

          await click(find("No organization selected"))
          await click(find("Create organization"))
          const input = `document.querySelector("#create-org input")`
          await view.evaluate(until(`document.activeElement === ${input}`))
          await view.type("Initech")
          await click(`document.querySelector("#create-org [type=submit]")`)
          expect(await readToast("The organization was not created. Try again.")).toBe(true)
          expect(await view.evaluate(`!!${input}`)).toBe(true)
        } finally {
          await agent.send("POST", "/api/auth/organization/delete", { organizationId: org.id })
        }
      })
    },
  )

  test.skipIf(!enabled)(
    "a dashboard load names the active organization from the list, and a switch names the new one from the session cookie that the switch wrote",
    async () => {
      await withAgent(async (agent) => {
        const make = async (name: string) => {
          const slug = `${name.toLowerCase().replace(" ", "-")}-${crypto.randomUUID().slice(0, 8)}`
          const body = { name, slug }
          return (await agent.send<{ id: string }>("POST", "/api/auth/organization/create", body))
            .body.id
        }
        const [first, second] = [await make("First Acme"), await make("Second Acme")]
        try {
          for (const organizationId of [second, first]) {
            await agent.send("POST", "/api/auth/organization/set-active", { organizationId })
            const { body } = await agent.json<{ session: { activeOrganizationId: string } }>(
              "/api/auth/get-session",
            )
            expect(body.session.activeOrganizationId).toBe(organizationId)
          }

          // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
          await using view = new Bun.WebView({
            backend: { type: "chrome", url: false },
            height: 844,
            width: 1280,
          })
          await view.navigate("about:blank")
          await view.cdp("Network.enable", {})
          await view.cdp("Network.setCookies", {
            cookies: [...agent.cookies].map(([key, value]) => ({ name: key, url: WEB, value })),
          })
          const click = async (node: string) => {
            await view.evaluate(until(node))
            await view.evaluate(`${node}.click()`)
          }

          await view.navigate(`${WEB}/dashboard`)
          await view.evaluate(until(`${NAME} === "First Acme"`))
          await click(find("First Acme"))
          await click(find("Second Acme"))
          await view.evaluate(until(`${NAME} === "Second Acme"`))
          await view.reload()
          await view.evaluate(until(`${NAME} === "Second Acme"`))
        } finally {
          for (const organizationId of [first, second])
            await agent.send("POST", "/api/auth/organization/delete", { organizationId })
        }
      })
    },
  )
}
