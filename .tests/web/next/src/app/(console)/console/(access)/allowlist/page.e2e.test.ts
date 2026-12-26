import { describe, expect, test } from "bun:test"

import { MAX_EMAIL_LENGTH } from "../../../../../../../../../packages/config/src/limits"
import { features } from "../../../../../../../../../packages/config/src/site"
import { enabled, WEB, withAgent } from "../../../../../../../../stack"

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

const ADD = `[...document.querySelectorAll("button")].find((node) => node.textContent.includes("Add rule"))`
const INPUT = `document.querySelector("[data-slot=dialog-content] input[name=value]")`

// Zero while the dialog's content and its buttons end inside it
const OVERRUN = `(() => {
  const box = document.querySelector("[data-slot=dialog-content]")
  const { right } = box.getBoundingClientRect()
  const past = [...box.querySelectorAll("button")].map((node) => node.getBoundingClientRect().right - right)
  return Math.max(0, box.scrollWidth - box.clientWidth, ...past)
})()`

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
        "a long address stays inside the Add rule dialog at %i px",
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
              until(`Object.keys(${ADD} ?? {}).some((key) => key.startsWith("__reactProps"))`),
            )
            await view.evaluate(`${ADD}.click()`)
            await view.evaluate(until(INPUT))
            for (const length of [48, 60, MAX_EMAIL_LENGTH]) {
              const typed = address(length)
              expect(typed).toHaveLength(length)
              await view.evaluate(`(${INPUT}.focus(), ${INPUT}.select())`)
              await view.cdp("Input.insertText", { text: typed })
              await view.evaluate(
                until(
                  `document.querySelector("[data-slot=dialog-content]").textContent.includes(${JSON.stringify(`${typed} gets console access`)})`,
                ),
              )
              expect({ length, overrun: await view.evaluate<number>(OVERRUN) }).toEqual({
                length,
                overrun: 0,
              })
            }
          })
        },
      )
    },
  )
}
