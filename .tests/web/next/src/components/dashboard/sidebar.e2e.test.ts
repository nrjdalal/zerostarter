import { expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { enabled, signInAsAgent, signOut, WEB, withAgent } from "../../../../../stack"
import type { Client } from "../../../../../stack"
import { openView, until } from "../../../../../view"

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
          await using view = await openView({ client: agent, height: 844, width: 390 })
          await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
            source: `{
            const send = window.fetch
            window.fetch = (input, init) =>
              /organization\\/(create|set-active)$/.test(input.url ?? input)
                ? new Promise((resolve) => setTimeout(resolve, 100)).then(() => Response.json({ message: "Internal words" }, { status: 500 }))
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
          expect(await readToast("Can't switch. Try again.")).toBe(true)
          expect(await view.evaluate<string>("document.cookie")).not.toContain("last-active-org")

          await click(find("No organization selected"))
          await click(find("Create organization"))
          const input = `document.querySelector("#create-org input")`
          await view.evaluate(until(`document.activeElement === ${input}`))
          await view.type("Initech")
          await click(`document.querySelector("#create-org [type=submit]")`)
          expect(await readToast("Organization not created. Try again.")).toBe(true)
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

          await using view = await openView({ client: agent, height: 844, width: 1280 })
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

  test.skipIf(!enabled)(
    "the next load's HTML names the organization, a rename made elsewhere shows on that same load, another session's HTML holds no name, and a log out clears it",
    async () => {
      const maker = await signInAsAgent()
      const slug = `early-acme-${crypto.randomUUID().slice(0, 8)}`
      const { body: org } = await maker.send<{ id: string }>(
        "POST",
        "/api/auth/organization/create",
        { name: "Early Acme", slug },
      )
      const organizationId = org.id
      const other = await signInAsAgent()
      const agent = await signInAsAgent()
      const named = async (client: Client) =>
        /font-medium[^>]*>Early Acme</.test(await (await client.fetch(`${WEB}/dashboard`)).text())
      try {
        for (const client of [agent, other])
          await client.send("POST", "/api/auth/organization/set-active", { organizationId })
        expect(await named(agent)).toBe(false)

        await using view = await openView({ client: agent, height: 844, width: 1280 })
        const click = async (node: string) => {
          await view.evaluate(until(node))
          await view.evaluate(`${node}.click()`)
        }
        const saved = `document.cookie.split("; ").find((one) => one.startsWith("org-name="))`
        await view.navigate(`${WEB}/dashboard`)
        await view.evaluate(until(`${NAME} === "Early Acme" && ${saved}`))
        const value = (await view.evaluate<string>(saved)).slice("org-name=".length)
        for (const client of [agent, other]) client.cookies.set("org-name", value)
        expect(await named(agent)).toBe(true)
        expect(await named(other)).toBe(false)

        await maker.send("POST", "/api/auth/organization/update", {
          organizationId,
          data: { name: "Renamed Acme" },
        })
        await view.reload()
        await view.evaluate(until(`${NAME} === "Renamed Acme" && ${saved}.includes("Renamed")`))

        await click(find("agent@local.host"))
        await click(find("Log out"))
        // WHY: the page load ends a wait that runs inside the page, so this one reads the address from outside.
        while (view.url !== `${WEB}/`) await Bun.sleep(50)
        expect(await view.evaluate<string>("document.cookie")).not.toContain("org-name")
      } finally {
        await maker.send("POST", "/api/auth/organization/delete", { organizationId })
        for (const client of [maker, other]) await signOut(client)
      }
    },
  )
}
