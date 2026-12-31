import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../../../packages/config/src/site"
import {
  enabled,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_ID,
  seedUser,
  signInAs,
  WEB,
  withSql,
} from "../../../../../../../../../stack"
import type { Client } from "../../../../../../../../../stack"
import { hydrated, openView, until } from "../../../../../../../../../view"

const SETTINGS = "/dashboard/user/settings"
const DEVICES = `${SETTINGS}/devices`

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"

const ROWS = `[...document.querySelectorAll("main [role=listitem]")]`
const button = (name: string) =>
  `[...document.querySelectorAll("main button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === "${name}")`

const secretOf = (client: Client) => {
  const cookie = [...client.cookies].find(([name]) => name.endsWith("session_token"))![1]
  return decodeURIComponent(cookie).split(".")[0]
}

const withDevices = async (
  step: (devices: { laptop: Client; phone: Client; sql: Bun.SQL }) => Promise<void>,
) => {
  await seedUser()
  try {
    await withSql(async (sql) => {
      const [laptop, phone] = [await signInAs(sql, SEEDED_ID), await signInAs(sql, SEEDED_ID)]
      await sql`update session set user_agent = ${IPHONE}, updated_at = now() - interval '2 days' where token = ${secretOf(phone)}`
      await step({ laptop, phone, sql })
    })
  } finally {
    await removeSeededUser()
  }
}

describe.skipIf(!enabled || !POSTGRES_URL)(
  "web/next/src/app/(protected)/dashboard/user/settings/devices/page.tsx",
  () => {
    test("the first HTML holds the list, and neither it nor its data holds a token", async () => {
      await withDevices(async ({ laptop, phone }) => {
        const html = await laptop.fetch(`${WEB}${DEVICES}`)
        // WHY: Next sends a data request on to an address that names the state it came with.
        const init = { headers: { rsc: "1" } }
        const sentOn = (await laptop.fetch(`${WEB}${DEVICES}`, init)).headers.get("location")!
        const data = await laptop.fetch(new URL(sentOn, WEB).href, init)
        const answers = [await html.text(), await data.text()]
        for (const answer of answers) {
          expect(answer).toContain("Safari on iPhone")
          expect(answer).toContain("2 days ago")
          expect(answer).not.toContain("18_7")
          for (const client of [laptop, phone]) expect(answer).not.toContain(secretOf(client))
        }
      })
    })

    test("Settings leads to it by one link, holds no list and asks for none", async () => {
      await withDevices(async ({ laptop }) => {
        const html = await (await laptop.fetch(`${WEB}${SETTINGS}`)).text()
        expect(html).toContain(`href="${DEVICES}"`)
        expect(html).not.toContain("Safari on iPhone")
        await using view = await openView({ client: laptop })
        await view.navigate(`${WEB}${SETTINGS}`)
        const link = `document.querySelector('main a[href="${DEVICES}"]')`
        await view.evaluate(hydrated(link))
        const asked = `performance.getEntriesByType("resource").filter(({ name }) => name.includes("sessions")).length`
        expect(await view.evaluate<number>(asked)).toBe(0)
        await view.evaluate(`${link}.click()`)
        await view.evaluate(until(`${ROWS}.length === 2`))
        expect(await view.evaluate<number>(asked)).toBe(0)
      })
    })

    test("a log out ends that session, and its row leaves with the focus on the list", async () => {
      await withDevices(async ({ laptop, phone, sql }) => {
        await using view = await openView({ client: laptop })
        await view.navigate(`${WEB}${DEVICES}`)
        const logOut = button("Log out Safari on iPhone")
        await view.evaluate(hydrated(logOut))
        await view.evaluate(`${logOut}.focus()`)
        await view.press("Enter")
        await view.evaluate(until(`${ROWS}.length === 1`))
        expect(await view.evaluate<string>(`document.activeElement.role`)).toBe("list")
        const left = await sql`select token from session where user_id = ${SEEDED_ID}`
        expect(left.map(({ token }: { token: string }) => token)).toEqual([secretOf(laptop)])
        const sentHome = await phone.fetch(`${WEB}${DEVICES}`)
        const answer = `${sentHome.headers.get("location")} ${await sentHome.text()}`
        expect(answer).toContain("/?error=signed_out")
        expect(answer).not.toContain("This device")
      })
    })

    test("a session that ended in between leaves too, with the focus on the list", async () => {
      await withDevices(async ({ laptop, phone, sql }) => {
        await using view = await openView({ client: laptop })
        await view.navigate(`${WEB}${DEVICES}`)
        const logOut = button("Log out Safari on iPhone")
        await view.evaluate(hydrated(logOut))
        await sql`delete from session where token = ${secretOf(phone)}`
        await view.evaluate(`${logOut}.focus()`)
        await view.press("Enter")
        await view.evaluate(until(`${ROWS}.length === 1`))
        expect(await view.evaluate<string>(`document.activeElement.role`)).toBe("list")
      })
    })

    const pages = ["/docs", "/", "/waitlist"]
    if (features.docs && features.waitlist)
      test("a logged-out device stays gone when Back returns later", async () => {
        await withDevices(async ({ laptop }) => {
          await using view = await openView({ client: laptop })
          await view.navigate(`${WEB}${DEVICES}`)
          const logOut = button("Log out Safari on iPhone")
          await view.evaluate(hydrated(logOut))
          await view.evaluate(`${logOut}.click()`)
          await view.evaluate(until(`${ROWS}.length === 1`))
          // WHY: Next keeps the last three sections with their state, so Back has to go past those.
          for (const page of pages) {
            await view.evaluate(`window.next.router.push("${page}")`)
            await view.evaluate(until(`location.pathname === "${page}"`))
          }
          await view.evaluate(`history.go(-${pages.length})`)
          await view.evaluate(until(`location.pathname === "${DEVICES}" && ${ROWS}.length > 0`))
          const shown = await view.evaluate<string>(`document.querySelector("main").innerText`)
          expect(shown).not.toContain("Safari on iPhone")
        })
      })

    test("a cut list says so under it, and Log out others ends those too", async () => {
      await withDevices(async ({ laptop, sql }) => {
        await sql`insert into session (id, token, user_id, created_at, updated_at, expires_at)
          select 'golden-' || n, 'golden-token-' || n, ${SEEDED_ID}, now(), now() - interval '3 days', now() + interval '1 day'
          from generate_series(1, 60) n`
        const line = "Older devices are not shown. Log out others ends them too."
        expect(await (await laptop.fetch(`${WEB}${DEVICES}`)).text()).toContain(line)
        await using view = await openView({ client: laptop })
        await view.navigate(`${WEB}${DEVICES}`)
        await view.evaluate(hydrated(button("Log out others")))
        const shown = `document.querySelector("main").innerText`
        expect(await view.evaluate<string>(shown)).toContain("This device")
        await view.evaluate(`${button("Log out others")}.click()`)
        await view.evaluate(until(`${ROWS}.length === 1`))
        expect(await view.evaluate<string>(shown)).not.toContain(line)
        expect(await sql`select id from session where user_id = ${SEEDED_ID}`).toHaveLength(1)
      })
    })

    test("Log out others ends one that came after the page opened too", async () => {
      await withDevices(async ({ laptop, sql }) => {
        await using view = await openView({ client: laptop })
        await view.navigate(`${WEB}${DEVICES}`)
        await view.evaluate(hydrated(button("Log out others")))
        await signInAs(sql, SEEDED_ID)
        await view.evaluate(`${button("Log out others")}.click()`)
        await view.evaluate(until(`${ROWS}.length === 1`))
        expect(await sql`select id from session where user_id = ${SEEDED_ID}`).toHaveLength(1)
      })
    })
  },
)
