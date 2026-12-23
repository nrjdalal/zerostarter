import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import {
  Client,
  enabled,
  POSTGRES_URL,
  WEB,
  withAgent,
  withAgentAs,
} from "../../../../../../../stack"

const LAYOUT = "console-docs"

if (features.internalDocs) {
  describe.skipIf(!enabled)("web/next/src/app/(console)/console/docs/layout.tsx", () => {
    test("an anonymous visitor's response holds none of the docs layout", async () => {
      expect(await (await new Client(WEB).fetch("/console/docs")).text()).not.toContain(LAYOUT)
    })

    test.skipIf(!POSTGRES_URL)("a user's response holds none of the docs layout", async () => {
      await withAgentAs("user", async (agent) => {
        expect(await (await agent.fetch(`${WEB}/console/docs`)).text()).not.toContain(LAYOUT)
      })
    })

    test("the owner's response holds the docs layout", async () => {
      await withAgent(async (agent) => {
        expect(await (await agent.fetch(`${WEB}/console/docs`)).text()).toContain(LAYOUT)
      })
    })
  })
}
