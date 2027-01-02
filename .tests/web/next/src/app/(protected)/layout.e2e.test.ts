import { describe, expect, test } from "bun:test"

import {
  Client,
  directives,
  enabled,
  POSTGRES_URL,
  PRIVATE_DIRECTIVES,
  removeSeededUser,
  SEEDED_EMAIL,
  SEEDED_ID,
  seedUser,
  signInAs,
  WEB,
  withAgent,
  withSql,
} from "../../../../../stack"
import { hydrated, openView, send, until } from "../../../../../view"

const SETTINGS = "/dashboard/user/settings"
const DEVICES = `${SETTINGS}/devices`
const FIELD = "input[name=name]"
// WHY: the API counts a person's requests by their id, and the other files use up the count of the seeded one.
const NAMELESS_ID = "golden-nameless"
const LOG_OUT = `document.querySelector("main button[type=button]")`

const withNameless = async (step: (person: Client, sql: Bun.SQL) => Promise<void>) => {
  await seedUser()
  try {
    await withSql(async (sql) => {
      await sql`update "user" set id = ${NAMELESS_ID}, name = '' where id = ${SEEDED_ID}`
      await step(await signInAs(sql, NAMELESS_ID), sql)
    })
  } finally {
    await removeSeededUser()
  }
}

// WHY: what each page shows to the same person once they have a name
const PAGES = [
  [SETTINGS, "Manage your account settings."],
  [DEVICES, "Unknown device"],
]

// WHY: a page load holds the words of the field, and a data request names the component that draws it.
const ASKS = /Your name|AskName/
const load = async (person: Client, path: string) => (await person.fetch(`${WEB}${path}`)).text()
// WHY: Next sends a data request on to an address that names the state it came with.
const navigate = async (person: Client, path: string) => {
  const init = { headers: { rsc: "1" } }
  const sentOn = (await person.fetch(`${WEB}${path}`, init)).headers.get("location")!
  return (await person.fetch(new URL(sentOn, WEB).href, init)).text()
}

// The protected layout in web/next/src/app/(protected)/layout.tsx on a running stack: an anonymous visitor is sent home (by the redirects() rule in web/next/next.config.ts, before the layout renders), and the signed-in agent, carrying the API's session cookie, gets the dashboard.

describe.skipIf(!enabled)("web/next/src/app/(protected)/layout.tsx", () => {
  test.each([
    ["page load", {}],
    ["client navigation", { rsc: "1" }],
  ])("an anonymous visitor's %s is sent home", async (_, headers) => {
    const response = await new Client(WEB).fetch("/dashboard", { headers })
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("/?error=signed_out")
  })

  test("the signed-in agent gets the dashboard", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/dashboard`)
      expect(response.status).toBe(200)
      expect(directives(response.headers.get("cache-control"))).toEqual(
        expect.arrayContaining(PRIVATE_DIRECTIVES),
      )
    })
  })

  describe.skipIf(!POSTGRES_URL)("a person with no name", () => {
    test("gets the field in place of each page, and nothing of the page is in the answer", async () => {
      await withNameless(async (person, sql) => {
        expect(await load(person, "/dashboard")).toContain("Your name")
        for (const read of [load, navigate])
          for (const [path, shown] of PAGES) {
            const answer = await read(person, path)
            expect(answer).toContain(read === load ? "Your name" : "AskName")
            for (const part of [shown, "page-header", SEEDED_EMAIL])
              expect(answer).not.toContain(part)
          }
        await sql`update "user" set name = 'golden.seed' where id = ${NAMELESS_ID}`
        for (const read of [load, navigate])
          for (const [path, shown] of PAGES) {
            const answer = await read(person, path)
            expect(answer).toContain(shown)
            expect(answer).not.toMatch(ASKS)
          }
      })
    })

    test("types one, also the part before their own @, and gets the page at the same address, asked once", async () => {
      await withNameless(async (person, sql) => {
        const [path, shown] = PAGES.at(-1)!
        await using view = await openView({ client: person })
        await view.navigate(`${WEB}${path}?from=mail`)
        await view.evaluate(hydrated(`document.querySelector("${FIELD}")`))
        for (const [typed, error] of [
          ["   ", "Enter your name."],
          ["a".repeat(65), "Use 64 characters or fewer."],
        ]) {
          await view.evaluate(send(FIELD, typed))
          await view.evaluate(
            until(`document.querySelector("[role=alert]")?.textContent === "${error}"`),
          )
        }
        const [before] = await sql`select name from "user" where id = ${NAMELESS_ID}`
        expect(before.name).toBe("")
        await view.evaluate(send(FIELD, " golden.seed "))
        await view.evaluate(until(`document.body.innerText.includes("${shown}")`))
        expect(await view.evaluate<string>("location.pathname + location.search")).toBe(
          `${path}?from=mail`,
        )
        const [after] = await sql`select name from "user" where id = ${NAMELESS_ID}`
        expect(after.name).toBe("golden.seed")
        for (const [again] of PAGES) expect(await load(person, again)).not.toMatch(ASKS)
      })
    })

    test("can log out there", async () => {
      await withNameless(async (person, sql) => {
        await using view = await openView({ client: person })
        await view.navigate(`${WEB}/dashboard`)
        await view.evaluate(hydrated(LOG_OUT))
        await view.evaluate(`${LOG_OUT}.click()`)
        while ((await sql`select id from session where user_id = ${NAMELESS_ID}`).length)
          await Bun.sleep(50)
      })
    })
  })

  test("nobody who is signed out sees the field", async () => {
    for (const [path] of PAGES)
      for (const cookie of ["", "made-up"]) {
        const visitor = new Client(WEB)
        if (cookie) visitor.cookies.set("better-auth.session_token", cookie)
        for (const read of [load, navigate]) expect(await read(visitor, path)).not.toMatch(ASKS)
      }
  })

  test("the sidebar opens from its cookie", async () => {
    await withAgent(async (agent) => {
      for (const [cookie, state] of [
        ["true", "expanded"],
        ["false", "collapsed"],
      ]) {
        agent.cookies.set("sidebar_state", cookie)
        const response = await agent.fetch(`${WEB}/dashboard`)
        expect(await response.text()).toContain(`data-state="${state}"`)
      }
    })
  })
})
