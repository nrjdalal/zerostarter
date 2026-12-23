import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../../packages/config/src/site"
import {
  Client,
  enabled,
  POSTGRES_URL,
  WEB,
  withAgent,
  withAgentAs,
} from "../../../../../../../../stack"

const TEXT = "internal docs live here"

if (features.internalDocs) {
  describe.skipIf(!enabled)("web/next/src/app/(console)/console/docs/[[...slug]]/page.tsx", () => {
    test("the console docs do not exist for an anonymous visitor", async () => {
      const response = await new Client(WEB).fetch("/console/docs")
      expect(response.status).toBe(404)
      expect(await response.text()).not.toContain(TEXT)
    })

    test.skipIf(!POSTGRES_URL)("a user's response holds none of the console docs", async () => {
      await withAgentAs("user", async (agent) => {
        expect(await (await agent.fetch(`${WEB}/console/docs`)).text()).not.toContain(TEXT)
      })
    })

    test("the owner gets the console docs", async () => {
      await withAgent(async (agent) => {
        const response = await agent.fetch(`${WEB}/console/docs`)
        expect(response.status).toBe(200)
        expect(response.headers.get("content-type")).toContain("text/html")
        expect(await response.text()).toContain(TEXT)
      })
    })
  })
}
