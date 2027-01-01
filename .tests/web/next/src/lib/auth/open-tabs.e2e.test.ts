import { expect, test } from "bun:test"

import {
  AGENT_EMAIL,
  enabled,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_EMAIL,
  SEEDED_ID,
  seedUser,
  signInAs,
  signOut,
  WEB,
  withAgent,
  withSql,
} from "../../../../../stack"
import { hydrated, openView } from "../../../../../view"

const SETTINGS = `${WEB}/dashboard/user/settings`
const find = (label: string) =>
  `[...document.querySelectorAll("button, [role=menuitem]")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`

// WHY: a read that is under way while the page loads again is lost, so each one is asked again.
const comes = async (view: Bun.WebView, condition: string) => {
  while (!(await view.evaluate<boolean>(`!!(${condition})`).catch(() => false))) await Bun.sleep(50)
}

test.skipIf(!enabled || !POSTGRES_URL)("an open tab follows a sign-in in another tab", async () => {
  await seedUser()
  try {
    await withSql((sql) =>
      withAgent(async (agent) => {
        await using open = await openView({ client: agent })
        await open.navigate(SETTINGS)
        await open.evaluate(hydrated(find(AGENT_EMAIL)))
        const person = await signInAs(sql, SEEDED_ID)
        await using other = await openView({ client: person })
        await other.navigate(`${WEB}/dashboard`)
        await comes(open, `document.querySelector("main")?.innerText.includes("${SEEDED_EMAIL}")`)
        expect(await open.evaluate(`document.body.innerText.includes("${AGENT_EMAIL}")`)).toBe(
          false,
        )
        await signOut(person)
      }),
    )
  } finally {
    await removeSeededUser()
  }
})

test.skipIf(!enabled || !POSTGRES_URL)(
  "an open tab follows a second sign-in in another tab",
  async () => {
    await seedUser()
    try {
      await withSql((sql) =>
        withAgent(async (agent) => {
          await using open = await openView({ client: agent })
          await open.navigate(SETTINGS)
          await open.evaluate(hydrated(find(AGENT_EMAIL)))
          const person = await signInAs(sql, SEEDED_ID)
          await open.cdp("Network.setCookies", {
            cookies: [...person.cookies].map(([name, value]) => ({ name, url: WEB, value })),
          })
          await open.evaluate("void next.router.refresh()")
          await comes(open, `document.querySelector("main")?.innerText.includes("${SEEDED_EMAIL}")`)
          await using other = await openView({ client: agent })
          await other.navigate(`${WEB}/dashboard`)
          await comes(open, `document.querySelector("main")?.innerText.includes("${AGENT_EMAIL}")`)
          await signOut(person)
        }),
      )
    } finally {
      await removeSeededUser()
    }
  },
)

test.skipIf(!enabled)("an open tab follows a log out in another tab", async () => {
  await withAgent(async (agent) => {
    await using open = await openView({ client: agent })
    await open.navigate(SETTINGS)
    await open.evaluate(hydrated(find(AGENT_EMAIL)))
    await using other = await openView({ client: agent })
    await other.navigate(SETTINGS)
    for (const node of [find(AGENT_EMAIL), find("Log out")]) {
      await other.evaluate(hydrated(node))
      await other.evaluate(`${node}.click()`)
    }
    await comes(open, `location.pathname === "/" && document.body.checkVisibility()`)
  })
})
