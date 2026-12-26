import { describe, expect, test } from "bun:test"

import { MAX_EMAIL_LENGTH } from "../../../../../../../../../packages/config/src/limits"
import { features } from "../../../../../../../../../packages/config/src/site"
import { enabled, WEB, withAgent } from "../../../../../../../../stack"
import type { Client } from "../../../../../../../../stack"

const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

// WHY: one unbroken word is what a box cannot wrap by itself, and a domain label holds at most 63 characters.
const address = (length: number) => {
  const domain = [..."bcde"].map((letter) => letter.repeat(63)).join(".")
  return length === MAX_EMAIL_LENGTH
    ? `${"a".repeat(64)}@${domain.slice(0, length - 69)}.com`
    : `${"a".repeat(length - 12)}@example.com`
}

const button = (label: string) =>
  `[...document.querySelectorAll("button")].find((node) => node.textContent.trim() === "${label}")`
const DIALOG = `document.querySelector("[data-slot=dialog-content]")`
const CONFIRM = `document.querySelector("[data-slot=alert-dialog-content]")`
const INPUT = `document.querySelector("[data-slot=dialog-content] input[name=value]")`
const TOAST = `document.querySelector("[data-slot=toast-title]")`

// WHY: zero means a box's content and its buttons end inside it
const overrun = (box: string) => `(() => {
  const node = ${box}
  const { right } = node.getBoundingClientRect()
  const past = [...node.querySelectorAll("button")].map((button) => button.getBoundingClientRect().right - right)
  return Math.max(0, node.scrollWidth - node.clientWidth, ...past)
})()`

const removeRule = async (agent: Client, value: string) => {
  const { body } = await agent.json<{ data: { rules: { id: string; value: string }[] } }>(
    `/api/v1/admin/allowlist?page=1&perPage=100`,
  )
  const ids = body.data.rules.filter((rule) => rule.value === value).map((rule) => rule.id)
  if (ids.length > 0) await agent.send("DELETE", "/api/v1/admin/allowlist", { ids })
}

if (features.allowlist) {
  describe.skipIf(!enabled)(
    "web/next/src/app/(console)/console/(access)/allowlist/page.tsx",
    () => {
      test("the owner gets the allowlist page", async () => {
        await withAgent(async (agent) => {
          const response = await agent.fetch(`${WEB}/console/allowlist`)
          expect(response.status).toBe(200)
          expect(await response.text()).toContain("Allowlist")
        })
      })

      test.each([1280, 414])(
        "a long address stays inside the Add rule dialog, its toast and the Remove dialog at %i px",
        async (width) => {
          await withAgent(async (agent) => {
            // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
            await using view = new Bun.WebView({
              backend: { type: "chrome", url: false },
              height: 900,
              width,
            })
            await view.navigate("about:blank")
            await view.cdp("Network.setCookies", {
              cookies: [...agent.cookies].map(([name, value]) => ({ name, url: WEB, value })),
            })
            await view.navigate(`${WEB}/console/allowlist`)
            // WHY: a server-rendered button ignores a click until React hydrates it, which is when it gets its props key.
            await view.evaluate(
              until(
                `Object.keys(${button("Add rule")} ?? {}).some((key) => key.startsWith("__reactProps"))`,
              ),
            )
            await view.evaluate(`${button("Add rule")}.click()`)
            await view.evaluate(until(INPUT))
            for (const length of [48, 60, MAX_EMAIL_LENGTH]) {
              const typed = address(length)
              expect(typed).toHaveLength(length)
              await view.evaluate(`(${INPUT}.focus(), ${INPUT}.select())`)
              await view.cdp("Input.insertText", { text: typed })
              await view.evaluate(
                until(
                  `${DIALOG}.textContent.includes(${JSON.stringify(`${typed} gets console access`)})`,
                ),
              )
              expect({ length, overrun: await view.evaluate<number>(overrun(DIALOG)) }).toEqual({
                length,
                overrun: 0,
              })
            }

            const added = address(MAX_EMAIL_LENGTH)
            try {
              await view.evaluate(`${INPUT}.form.requestSubmit()`)
              await view.evaluate(until(`${TOAST}?.textContent.includes(${JSON.stringify(added)})`))
              expect(
                await view.evaluate<number>(`${TOAST}.scrollWidth - ${TOAST}.clientWidth`),
              ).toBe(0)

              const row = `[...document.querySelectorAll("tbody tr")].find((node) => node.textContent.includes(${JSON.stringify(added)}))`
              await view.evaluate(until(row))
              await view.evaluate(`${row}.querySelector("[role=checkbox]").click()`)
              await view.evaluate(until(button("Remove")))
              await view.evaluate(`${button("Remove")}.click()`)
              await view.evaluate(until(CONFIRM))
              expect(await view.evaluate<number>(overrun(CONFIRM))).toBe(0)
              await view.evaluate(
                `${CONFIRM}.querySelector("[data-slot=alert-dialog-action]").click()`,
              )
              await view.evaluate(until(`!${CONFIRM}`))
            } finally {
              await removeRule(agent, added)
            }
          })
        },
      )
    },
  )
}
