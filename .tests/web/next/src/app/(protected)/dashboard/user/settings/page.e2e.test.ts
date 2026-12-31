import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { fromRoot } from "../../../../../../../../root"
import {
  AGENT_EMAIL,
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
import { tmpDir } from "../../../../../../../../tmp"
import { hydrated, openView, send, until } from "../../../../../../../../view"

const sharp = createRequire(fromRoot("api/hono/package.json"))("sharp")

const PATH = "/dashboard/user/settings"

const USER_MENU = `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("${AGENT_EMAIL}"))`

// WHY: the button is painted before React hydrates it, so the press repeats until the dialog opens.
const openDialog = async (view: Bun.WebView) => {
  await view.navigate(`${WEB}${PATH}`)
  await view.evaluate(
    until(
      `document.querySelector("[role=dialog]") ?? void document.querySelector("section[aria-labelledby=delete-account] button")?.click()`,
    ),
  )
}

const SAVE_ORG_NAME = `document.cookie = "org-name=saved; path=/"`

const sendEmail = (email: string) => send("[role=dialog] input[name=email]", email)

const pressInDialog = (label: string) =>
  `[...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === "${label}").click()`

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
    "the dialog holds a wrong address, shows a refusal, then deletes the account",
    async () => {
      await withPerson(async (sql, person) => {
        const accounts = async () =>
          (await sql`select id from "user" where id = ${SEEDED_ID}`).length
        await using view = await openView({ client: person })
        await openDialog(view)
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
        expect(await accounts()).toBe(1)
        await sql`update "user" set banned = false where id = ${SEEDED_ID}`
        // WHY: the sidebar clears a saved organization the person is not in, so one is saved again just before the delete.
        await view.evaluate(`document.cookie = "last-active-org_${SEEDED_ID}=gone; path=/"`)
        await view.evaluate(SAVE_ORG_NAME)
        // WHY: the held row keeps the delete running while the person tries to leave the dialog.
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
        // WHY: the page load ends a wait that runs inside the page, so this one reads the address from outside.
        while (view.url !== `${WEB}/`) await Bun.sleep(50)
        expect(await accounts()).toBe(0)
        const left = await view.evaluate<string>("document.cookie")
        for (const name of ["last-active-org", "org-name=saved"]) expect(left).not.toContain(name)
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

  test("a photo over the size limit reaches the sidebar with no reload, and Remove takes it off", async () => {
    const noise = { mean: 128, sigma: 40, type: "gaussian" }
    const path = join(tmpDir("picture"), "photo.jpg")
    await sharp({ create: { background: "#000", channels: 3, height: 3024, noise, width: 4032 } })
      .jpeg({ quality: 90 })
      .toFile(path)
    expect(Bun.file(path).size).toBeGreaterThan(4 * 1024 * 1024)
    await withAgent(async (agent) => {
      await using view = await openView({ client: agent })
      await view.navigate(`${WEB}${PATH}`)
      // WHY: the input is painted before React hydrates it, and a photo set before that is lost.
      await view.evaluate(hydrated(`document.querySelector("main input[type=file]")`))
      await view.evaluate(`window.sameLoad = true`)
      const { root } = await view.cdp<{ root: { nodeId: number } }>("DOM.getDocument")
      const { nodeId } = await view.cdp<{ nodeId: number }>("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: "input[type=file]",
      })
      await view.cdp("DOM.setFileInputFiles", { nodeId, files: [path] })
      await view.evaluate(until(`${USER_MENU}?.querySelector("img")?.naturalHeight === 256`))
      await view.evaluate(`document.querySelector("[aria-label='Remove picture']").click()`)
      await view.evaluate(until(`${USER_MENU} && !${USER_MENU}.querySelector("img")`))
      expect(await view.evaluate<boolean>(`window.sameLoad`)).toBe(true)
    })
  })
})
