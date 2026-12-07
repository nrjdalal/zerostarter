import { describe, expect, test } from "bun:test"

import { Client, enabled, POSTGRES_URL, WEB, withAgent, withAgentAs } from "../../../../../../stack"

const TEXT = "Intentionally minimal"

describe.skipIf(!enabled)("web/next/src/app/(console)/console/page.tsx", () => {
  test("an anonymous visitor's response holds none of the console home", async () => {
    expect(await (await new Client(WEB).fetch("/console")).text()).not.toContain(TEXT)
  })

  test.skipIf(!POSTGRES_URL)("a user's response holds none of the console home", async () => {
    await withAgentAs("user", async (agent) => {
      expect(await (await agent.fetch(`${WEB}/console`)).text()).not.toContain(TEXT)
    })
  })

  test("the owner's response holds the console home", async () => {
    await withAgent(async (agent) => {
      expect(await (await agent.fetch(`${WEB}/console`)).text()).toContain(TEXT)
    })
  })
})
