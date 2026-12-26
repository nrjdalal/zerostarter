import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { fromRoot } from "../../../../../../../../root"
import {
  AGENT_EMAIL,
  enabled,
  openDisposable,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_EMAIL,
  SEEDED_ID,
  seedUser,
  signInAs,
  waitForBlocked,
  WEB,
  withAgent,
} from "../../../../../../../../stack"
import type { Client } from "../../../../../../../../stack"
import { tmpDir } from "../../../../../../../../tmp"

const sharp = createRequire(fromRoot("api/hono/package.json"))("sharp")

const PATH = "/dashboard/user/settings"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => {
    const found = ${condition}
    if (found) resolve(true)
    else requestAnimationFrame(read)
  }
  read()
})`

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

const typeEmail = (email: string) => `(() => {
  const input = document.querySelector("[role=dialog] input[name=email]")
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "${email}")
  input.dispatchEvent(new Event("input", { bubbles: true }))
  input.form.requestSubmit()
})()`

const pressInDialog = (label: string) =>
  `[...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === "${label}").click()`

const openAs = async (client: Client, cookies: Record<string, string> = {}) => {
  // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
  const view = new Bun.WebView({
    backend: { type: "chrome", url: false },
    height: 900,
    width: 1440,
  })
  await view.navigate("about:blank")
  await view.cdp("Network.setCookies", {
    cookies: [...client.cookies, ...Object.entries(cookies)].map(([name, value]) => ({
      name,
      url: WEB,
      value,
    })),
  })
  return view
}

describe.skipIf(!enabled)("web/next/src/app/(protected)/dashboard/user/settings/page.tsx", () => {
  test("the menu opens the page, and a new name reaches the sidebar with no reload", async () => {
    await withAgent(async (agent) => {
      await using view = await openAs(agent)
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
      await view.evaluate(`(() => {
        const input = document.querySelector("form input[name=name]")
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Renamed Agent")
        input.dispatchEvent(new Event("input", { bubbles: true }))
        input.form.requestSubmit()
      })()`)
      await view.evaluate(until(`${USER_MENU}?.textContent.includes("Renamed Agent")`))
      expect(await view.evaluate<boolean>(`window.sameLoad`)).toBe(true)
    })
  })

  test.skipIf(!POSTGRES_URL)(
    "the dialog holds a wrong address, shows a refusal, then deletes the account",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      const accounts = async () => (await sql`select id from "user" where id = ${SEEDED_ID}`).length
      try {
        const person = await signInAs(sql, SEEDED_ID)
        await using view = await openAs(person, { [`last-active-org_${SEEDED_ID}`]: "gone" })
        await openDialog(view)
        await view.evaluate(typeEmail("someone@example.com"))
        await view.evaluate(
          until(`document.querySelector("[role=dialog] input[aria-invalid=true]")`),
        )
        await sql`update "user" set banned = true where id = ${SEEDED_ID}`
        await view.evaluate(typeEmail(SEEDED_EMAIL.toUpperCase()))
        await view.evaluate(
          until(
            `document.querySelector("[role=dialog] [data-slot=alert]")?.textContent.includes("banned")`,
          ),
        )
        expect(await accounts()).toBe(1)
        await sql`update "user" set banned = false where id = ${SEEDED_ID}`
        // WHY: the held row keeps the delete running while the person tries to leave the dialog.
        await sql.begin(async (writer) => {
          await writer`select id from "user" where id = ${SEEDED_ID} for update`
          await view.evaluate(typeEmail(SEEDED_EMAIL))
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
        expect(await view.evaluate<string>("document.cookie")).not.toContain("last-active-org")
      } finally {
        await sql.end()
        await removeSeededUser()
      }
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a sign-in that ended elsewhere is asked to sign in again, also after the dialog is opened anew",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      try {
        await using view = await openAs(await signInAs(sql, SEEDED_ID))
        await openDialog(view)
        await sql`delete from session where user_id = ${SEEDED_ID}`
        await view.evaluate(typeEmail(SEEDED_EMAIL))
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
      } finally {
        await sql.end()
        await removeSeededUser()
      }
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a sign-in older than a day is asked to sign in again before any typing",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      try {
        const person = await signInAs(sql, SEEDED_ID)
        await sql`update session set created_at = now() - interval '2 days' where user_id = ${SEEDED_ID}`
        await using view = await openAs(person)
        await openDialog(view)
        const dialog = await view.evaluate<string>(
          `document.querySelector("[role=dialog]").innerText`,
        )
        expect(dialog).toContain("Sign in again to delete your account.")
        expect(await view.evaluate(`document.querySelector("[role=dialog] input")`)).toBeNull()
        await view.evaluate(pressInDialog("Sign in again"))
        while (view.url !== `${WEB}/`) await Bun.sleep(50)
        expect(await sql`select id from session where user_id = ${SEEDED_ID}`).toHaveLength(0)
        expect(await sql`select id from "user" where id = ${SEEDED_ID}`).toHaveLength(1)
      } finally {
        await sql.end()
        await removeSeededUser()
      }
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
      await using view = await openAs(agent)
      await view.navigate(`${WEB}${PATH}`)
      // WHY: the input is painted before React hydrates it, and a photo set before that is lost.
      await view.evaluate(
        until(
          `Object.keys(document.querySelector("main input[type=file]") ?? {}).some((key) => key.startsWith("__reactProps"))`,
        ),
      )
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
