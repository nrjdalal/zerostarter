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
  SEEDED_OWNER_EMAIL,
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

const call = (method: string) =>
  `fetch("${API}/api/deletions", { body: JSON.stringify({ email: "${SEEDED_EMAIL}" }), credentials: "include", headers: { "content-type": "application/json" }, method: "${method}" }).then((r) => r.status)`

// WHY: a press in another tab whose call lands after this tab's own, and before this tab reads the page again.
const OVERTAKE = (method: string) => `(() => {
  const { fetch } = window
  window.overtaken = 0
  window.fetch = async (...call) => {
    const answer = await fetch(...call)
    if (!answer.url.endsWith("/api/deletions")) return answer
    window.fetch = fetch
    window.overtaken = await ${call(method)}
    return answer
  }
})()`

const SAVE_ORG_NAME = `document.cookie = "org-name=saved; path=/"`

const sendEmail = (email: string) => send("[role=dialog] input[name=email]", email)

const pressInDialog = (label: string) =>
  `[...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === "${label}").click()`

// WHY: a person's own page streams in hidden, so a notice counts once it has a size.
const NOTICE = `[...document.querySelectorAll("[data-sidebar=footer] a")].find((a) => a.textContent === "Account pending deletion" && a.offsetHeight)`
const WAITS = `${REQUEST}?.textContent === "Keep my account" && !!${NOTICE}`
const KEPT = `${REQUEST}?.textContent === "Request deletion" && !${NOTICE}`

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
    "the dialog holds a wrong address and shows a refusal, then the menu shows the request on each page until Keep my account",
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
        await view.evaluate(until(`!document.querySelector("[role=dialog]") && ${WAITS}`))
        const zone = await view.evaluate<string>(`Intl.DateTimeFormat().resolvedOptions().timeZone`)
        const line = `Your account goes on ${dayAndTime((await time())!, zone)}.`
        // WHY: the section keeps its height and its button's width, and changes its words alone.
        expect(await view.evaluate(SECTION)).toEqual({
          ...section,
          button: "Keep my account",
          text: ["Delete account", line],
        })
        // WHY: the sentence with the time holds the focus, so a second Enter does not take the request back.
        await view.evaluate(until(`document.activeElement.textContent === ${JSON.stringify(line)}`))
        await view.press("Enter")
        expect(await view.evaluate(`${REQUEST}.ariaDisabled`)).not.toBe("true")
        expect(await time()).not.toBeNull()
        await view.navigate(`${WEB}/dashboard`)
        await view.evaluate(hydrated(NOTICE))
        expect(await view.evaluate(`document.querySelector("main").innerText`)).not.toContain(line)
        await view.evaluate(`window.sameLoad = true`)
        await view.evaluate(`${NOTICE}.click()`)
        await view.evaluate(until(WAITS))
        // WHY: on Settings, a keep and a request again work with no reload, and the button keeps the focus after a keep.
        for (const _ of [1, 2]) {
          await view.evaluate(`${REQUEST}.focus()`)
          await view.evaluate(`${REQUEST}.click()`)
          await view.evaluate(until(KEPT))
          expect(await time()).toBeNull()
          expect(await view.evaluate(SECTION)).toEqual({ ...section, focused: true })
          await view.evaluate(OPEN)
          await view.evaluate(sendEmail(SEEDED_EMAIL))
          await view.evaluate(until(`!document.querySelector("[role=dialog]") && ${WAITS}`))
        }
        expect(await view.evaluate(`window.sameLoad`)).toBe(true)
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "on a narrow phone the button keeps its place after a request",
    async () => {
      await withPerson(async (_sql, person) => {
        await using view = await openView({ client: person, width: 390 })
        const place = async () => {
          await view.navigate(`${WEB}${PATH}`)
          await view.evaluate(hydrated(REQUEST))
          // WHY: a fallback font wraps the sentence elsewhere.
          await view.evaluate(`document.fonts.ready.then(() => true)`)
          return view.evaluate(`${REQUEST}.getBoundingClientRect().top`)
        }
        const before = await place()
        expect(await view.evaluate(call("POST"))).toBe(200)
        expect(await place()).toBe(before)
        expect(await view.evaluate(`${REQUEST}.textContent`)).toBe("Keep my account")
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a request and a keep in another tab reach the menu, on a move to Settings with no reload",
    async () => {
      await withPerson(async (_sql, person) => {
        await using view = await openView({ client: person })
        await view.navigate(`${WEB}/dashboard`)
        const menu = USER_MENU.replace(AGENT_EMAIL, SEEDED_EMAIL)
        await view.evaluate(hydrated(menu))
        // WHY: a tab shares its cookies with this one, so the call stands for a press there.
        const inAnotherTab = (method: string) => view.evaluate(call(method))
        expect(await inAnotherTab("POST")).toBe(200)
        await view.evaluate(
          until(`document.querySelector('[role="menu"]') ?? void ${menu}.click()`),
        )
        await view.evaluate(`window.sameLoad = true`)
        await view.evaluate(`document.querySelector('[role="menu"] a[href="${PATH}"]').click()`)
        await view.evaluate(until(WAITS))
        await view.evaluate(`document.querySelector('main a[href="${PATH}/devices"]').click()`)
        await view.evaluate(until(`document.querySelector('main a[href="${PATH}"]')`))
        expect(await inAnotherTab("DELETE")).toBe(200)
        await view.evaluate(`document.querySelector('main a[href="${PATH}"]').click()`)
        await view.evaluate(until(KEPT))
        expect(await view.evaluate(`window.sameLoad`)).toBe(true)
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a keep or a request in another tab, before the page is read again, leaves a dialog and a button that work",
    async () => {
      await withPerson(async (_sql, person) => {
        await using view = await openView({ client: person })
        await openDialog(view)
        await view.evaluate(OVERTAKE("DELETE"))
        await view.evaluate(sendEmail(SEEDED_EMAIL))
        await view.evaluate(until(`window.overtaken && !document.querySelector("[role=dialog]")`))
        expect(await view.evaluate(`window.overtaken`)).toBe(200)
        expect(await view.evaluate(KEPT)).toBe(true)
        await view.evaluate(OPEN)
        await view.evaluate(sendEmail(SEEDED_EMAIL))
        await view.evaluate(until(`!document.querySelector("[role=dialog]") && ${WAITS}`))
        // WHY: the same the other way round, a new request before the page shows the keep.
        await view.evaluate(OVERTAKE("POST"))
        await view.evaluate(`${REQUEST}.click()`)
        await view.evaluate(until(`window.overtaken && ${REQUEST}.ariaDisabled !== "true"`))
        expect(await view.evaluate(WAITS)).toBe(true)
        await view.evaluate(`${REQUEST}.click()`)
        await view.evaluate(until(KEPT))
      })
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "the folded menu keeps the notice's height and names it, and a phone's Menu holds it",
    async () => {
      await withPerson(async (sql, person) => {
        await sql`update "user" set delete_at = now() at time zone 'utc' + interval '1 day' where id = ${SEEDED_ID}`
        const box = `[${NOTICE}.offsetWidth, ${NOTICE}.offsetHeight]`
        await using view = await openView({ client: person })
        await view.navigate(`${WEB}/dashboard`)
        await view.evaluate(hydrated(NOTICE))
        const height = (await view.evaluate<number[]>(box))[1]
        await view.evaluate(`document.querySelector("[data-sidebar=trigger]").click()`)
        await view.evaluate(until(`${NOTICE}.offsetWidth === ${height}`))
        expect(await view.evaluate<number[]>(box)).toEqual([height, height])
        await view.evaluate(`${NOTICE}.focus()`)
        await view.evaluate(
          until(
            `document.querySelector("[data-slot=tooltip-content]")?.textContent === "Account pending deletion"`,
          ),
        )
        await using phone = await openView({ client: person, height: 896, width: 414 })
        await phone.navigate(`${WEB}/dashboard`)
        const menu = `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Menu") && b.offsetHeight)`
        await phone.evaluate(hydrated(menu))
        await phone.evaluate(`${menu}.click()`)
        await phone.evaluate(until(NOTICE))
        await phone.evaluate(`${NOTICE}.click()`)
        await phone.evaluate(until(`${REQUEST}?.textContent === "Keep my account"`))
      })
    },
  )

  test.skipIf(!POSTGRES_URL)("a request with another email is refused", async () => {
    await withPerson(async (sql, person) => {
      await using view = await openView({ client: person })
      await openDialog(view)
      await view.evaluate(`window.sameLoad = true`)
      await sql`update "user" set email = ${SEEDED_OWNER_EMAIL} where id = ${SEEDED_ID}`
      await view.evaluate(sendEmail(SEEDED_EMAIL))
      const anew = `!window.sameLoad && document.querySelector("main")?.innerText.includes("${SEEDED_OWNER_EMAIL}")`
      while (!(await view.evaluate(anew).catch(() => false))) await Bun.sleep(50)
      const [{ waits }] =
        await sql`select delete_at is not null as waits from "user" where id = ${SEEDED_ID}`
      expect(waits).toBe(false)
    })
  })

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
