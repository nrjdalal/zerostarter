import { describe, expect, test } from "bun:test"

import { dayAndTime } from "../../../../../../../../../web/next/src/lib/time"
import {
  AGENT_EMAIL,
  API,
  enabled,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_EMAIL,
  SEEDED_ID,
  seedUser,
  signInAs,
  waitForBlocked,
  WEB,
  withAgent,
  withSql,
} from "../../../../../../../../stack"
import type { Client } from "../../../../../../../../stack"
import { hydrated, openView, send, until } from "../../../../../../../../view"

const PATH = "/dashboard/user/settings"

const USER_MENU = `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("${AGENT_EMAIL}"))`

const REQUEST = `document.querySelector("section[aria-labelledby=delete-account] button")`

// WHY: the button is painted before React hydrates it, so the press repeats until the dialog opens. A real press also gives it the focus.
const OPEN = until(
  `document.querySelector("[role=dialog]") ?? void (${REQUEST}?.focus(), ${REQUEST}?.click())`,
)

const openDialog = async (view: Bun.WebView) => {
  await view.navigate(`${WEB}${PATH}`)
  await view.evaluate(OPEN)
}

const SECTION = `(() => {
  const section = document.querySelector("section[aria-labelledby=delete-account]")
  const button = section.querySelector("button")
  return {
    button: button.textContent,
    focused: document.activeElement === button,
    height: section.offsetHeight,
    text: [...section.querySelectorAll("h2, p")].map((node) => node.textContent),
    width: button.offsetWidth,
  }
})()`

const SAVE_ORG_NAME = `document.cookie = "org-name=saved; path=/"`

const sendEmail = (email: string) => send("[role=dialog] input[name=email]", email)

const pressInDialog = (label: string) =>
  `[...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === "${label}").click()`

const KEEP = `[...document.querySelectorAll("main button")].find((b) => b.textContent === "Keep my account")`
const LINES = `[...document.querySelectorAll("main p")].filter((p) => p.textContent.startsWith("Your account goes on ")).length`

const withPerson = async (step: (sql: Bun.SQL, person: Client) => Promise<void>) => {
  await seedUser()
  try {
    await withSql(async (sql) => step(sql, await signInAs(sql, SEEDED_ID)))
  } finally {
    await removeSeededUser()
  }
}

describe.skipIf(!enabled)("web/next/src/app/(protected)/dashboard/user/settings/page.tsx", () => {
  test("the menu opens the page, and a new name reaches the sidebar with no reload", async () => {
    await withAgent(async (agent) => {
      await using view = await openView({ client: agent })
      await view.navigate(`${WEB}/dashboard`)
      await view.evaluate(until(USER_MENU))
      // WHY: the button is painted before React hydrates it, so the press repeats until the menu opens.
      await view.evaluate(
        until(`document.querySelector('[role="menu"]') ?? void ${USER_MENU}.click()`),
      )
      await view.evaluate(`window.sameLoad = true`)
      await view.evaluate(`document.querySelector('[role="menu"] a[href="${PATH}"]').click()`)
      await view.evaluate(until(`document.querySelector("form input[name=name]")`))
      expect(await view.evaluate<string>(`document.querySelector("main").innerText`)).toContain(
        AGENT_EMAIL,
      )
      await view.evaluate(send("form input[name=name]", "Renamed Agent"))
      await view.evaluate(until(`${USER_MENU}?.textContent.includes("Renamed Agent")`))
      expect(await view.evaluate<boolean>(`window.sameLoad`)).toBe(true)
    })
  })

  test.skipIf(!POSTGRES_URL)(
    "the dialog holds a wrong address and shows a refusal, then the request shows once on each page until Keep my account",
    async () => {
      await withPerson(async (sql, person) => {
        const time = async (): Promise<Date | null> =>
          (await sql`select delete_at from "user" where id = ${SEEDED_ID}`)[0].delete_at
        await using view = await openView({ client: person })
        await view.navigate(`${WEB}${PATH}`)
        await view.evaluate(hydrated(REQUEST))
        const section = await view.evaluate<Record<string, unknown>>(SECTION)
        expect(section).toMatchObject({ button: "Request deletion", focused: false })
        await view.evaluate(OPEN)
        await view.evaluate(sendEmail("someone@example.com"))
        await view.evaluate(
          until(`document.querySelector("[role=dialog] input[aria-invalid=true]")`),
        )
        await sql`update "user" set banned = true where id = ${SEEDED_ID}`
        await view.evaluate(sendEmail(SEEDED_EMAIL.toUpperCase()))
        await view.evaluate(
          until(
            `document.querySelector("[role=dialog] [data-slot=alert]")?.textContent.includes("A blocked account")`,
          ),
        )
        expect(await time()).toBeNull()
        await sql`update "user" set banned = false where id = ${SEEDED_ID}`
        // WHY: the held row keeps the request running while the person tries to leave the dialog.
        await sql.begin(async (writer) => {
          await writer`select id from "user" where id = ${SEEDED_ID} for update`
          await view.evaluate(sendEmail(SEEDED_EMAIL))
          await waitForBlocked(sql, 1)
          await view.evaluate(pressInDialog("Cancel"))
          await view.press("Escape")
          expect(
            await view.evaluate(`document.querySelector("[role=dialog]").matches("[data-open]")`),
          ).toBe(true)
        })
        await view.evaluate(until(`!document.querySelector("[role=dialog]") && ${LINES} === 1`))
        // WHY: the section stays as it was but for the words on its button, which holds the focus and its width.
        await view.evaluate(until(`document.activeElement === ${REQUEST}`))
        expect(await view.evaluate(SECTION)).toEqual({
          ...section,
          button: "Deletion requested",
          focused: true,
        })
        const zone = await view.evaluate<string>(`Intl.DateTimeFormat().resolvedOptions().timeZone`)
        const line = `Your account goes on ${dayAndTime((await time())!, zone)}.`
        const shown = `[...document.querySelectorAll("main p")].filter((p) => p.textContent === ${JSON.stringify(line)}).length`
        expect(await view.evaluate<number>(shown)).toBe(1)
        await view.navigate(`${WEB}/dashboard`)
        await view.evaluate(until(`${LINES} === 1`))
        expect(await view.evaluate<number>(shown)).toBe(1)
        await view.evaluate(hydrated(KEEP))
        await view.evaluate(`${KEEP}.click()`)
        await view.evaluate(until(`${LINES} === 0`))
        expect(await time()).toBeNull()
        // WHY: on Settings, a request, a keep and a request again all work with no reload.
        await openDialog(view)
        await view.evaluate(`window.sameLoad = true`)
        for (const _ of [1, 2]) {
          await view.evaluate(sendEmail(SEEDED_EMAIL))
          await view.evaluate(until(`!document.querySelector("[role=dialog]") && ${LINES} === 1`))
          await view.evaluate(`${KEEP}.focus()`)
          await view.evaluate(`${KEEP}.click()`)
          await view.evaluate(until(`${LINES} === 0`))
          expect(await view.evaluate(`document.activeElement.tagName`)).toBe("MAIN")
          expect(await view.evaluate(SECTION)).toEqual(section)
          await view.evaluate(OPEN)
        }
        expect(await view.evaluate(`window.sameLoad`)).toBe(true)
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a request and a keep in another tab reach the line above, on a move with no reload",
    async () => {
      await withPerson(async (_sql, person) => {
        await using view = await openView({ client: person })
        await view.navigate(`${WEB}/dashboard`)
        const menu = USER_MENU.replace(AGENT_EMAIL, SEEDED_EMAIL)
        await view.evaluate(hydrated(menu))
        // WHY: a tab shares its cookies with this one, so the call stands for a press there.
        const inAnotherTab = (method: string) =>
          view.evaluate(
            `fetch("${API}/api/deletions", { credentials: "include", method: "${method}" }).then((r) => r.status)`,
          )
        expect(await inAnotherTab("POST")).toBe(200)
        await view.evaluate(
          until(`document.querySelector('[role="menu"]') ?? void ${menu}.click()`),
        )
        await view.evaluate(`window.sameLoad = true`)
        await view.evaluate(`document.querySelector('[role="menu"] a[href="${PATH}"]').click()`)
        await view.evaluate(
          until(`${REQUEST}?.textContent === "Deletion requested" && ${LINES} === 1`),
        )
        await view.evaluate(`document.querySelector('main a[href="${PATH}/devices"]').click()`)
        await view.evaluate(until(`document.querySelector('main a[href="${PATH}"]')`))
        expect(await inAnotherTab("DELETE")).toBe(200)
        await view.evaluate(`document.querySelector('main a[href="${PATH}"]').click()`)
        await view.evaluate(
          until(`${REQUEST}?.textContent === "Request deletion" && ${LINES} === 0`),
        )
        expect(await view.evaluate(`window.sameLoad`)).toBe(true)
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a keep in another tab, before the page shows the request, leaves a dialog that works",
    async () => {
      await withPerson(async (_sql, person) => {
        await using view = await openView({ client: person })
        await openDialog(view)
        await view.evaluate(`(() => {
          const { fetch } = window
          window.fetch = async (...call) => {
            const answer = await fetch(...call)
            if (!answer.url.endsWith("/api/deletions")) return answer
            window.fetch = fetch
            const kept = await fetch(answer.url, { credentials: "include", method: "DELETE" })
            window.kept = kept.status
            return answer
          }
        })()`)
        await view.evaluate(sendEmail(SEEDED_EMAIL))
        await view.evaluate(until(`window.kept && !document.querySelector("[role=dialog]")`))
        expect(await view.evaluate(`window.kept`)).toBe(200)
        expect(await view.evaluate<number>(LINES)).toBe(0)
        await view.evaluate(OPEN)
        await view.evaluate(sendEmail(SEEDED_EMAIL))
        await view.evaluate(until(`!document.querySelector("[role=dialog]") && ${LINES} === 1`))
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a sign-in that ended elsewhere is asked to sign in again, also after the dialog is opened anew",
    async () => {
      await withPerson(async (sql, person) => {
        await using view = await openView({ client: person })
        await openDialog(view)
        await sql`delete from session where user_id = ${SEEDED_ID}`
        await view.evaluate(sendEmail(SEEDED_EMAIL))
        const asked = until(
          `document.querySelector("[role=dialog] [data-slot=alert]")?.textContent.includes("Sign in again")`,
        )
        await view.evaluate(asked)
        await view.evaluate(pressInDialog("Cancel"))
        await view.evaluate(until(`!document.querySelector("[role=dialog]")`))
        await view.evaluate(
          `document.querySelector("section[aria-labelledby=delete-account] button").click()`,
        )
        await view.evaluate(asked)
        expect(await view.evaluate(`document.querySelector("[role=dialog] input")`)).toBeNull()
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a sign-in older than a day is asked to sign in again before any typing",
    async () => {
      await withPerson(async (sql, person) => {
        await sql`update session set created_at = now() - interval '2 days' where user_id = ${SEEDED_ID}`
        await using view = await openView({ client: person })
        await openDialog(view)
        const dialog = await view.evaluate<string>(
          `document.querySelector("[role=dialog]").innerText`,
        )
        expect(dialog).toContain("Sign in again to delete your account.")
        expect(await view.evaluate(`document.querySelector("[role=dialog] input")`)).toBeNull()
        await view.evaluate(SAVE_ORG_NAME)
        await view.evaluate(pressInDialog("Sign in again"))
        while (view.url !== `${WEB}/`) await Bun.sleep(50)
        expect(await view.evaluate<string>("document.cookie")).not.toContain("org-name=saved")
        expect(await sql`select id from session where user_id = ${SEEDED_ID}`).toHaveLength(0)
        expect(await sql`select id from "user" where id = ${SEEDED_ID}`).toHaveLength(1)
      })
    },
  )
})
