import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/(llms.txt)/llms-full.txt/route.ts", () => {
  test("llms-full.txt is markdown that carries the docs while they are on", async () => {
    const response = await new Client(WEB).fetch("/llms-full.txt")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/markdown")
    expect(await response.text()).toContain(features.docs ? "/docs)" : "# ")
  })
})
