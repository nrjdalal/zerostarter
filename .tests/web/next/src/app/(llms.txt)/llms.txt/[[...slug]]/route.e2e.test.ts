import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import { Client, dev, enabled, WEB } from "../../../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/(llms.txt)/llms.txt/[[...slug]]/route.ts", () => {
  test("llms.txt is markdown that links the docs while they are on", async () => {
    const response = await new Client(WEB).fetch("/llms.txt")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/markdown")
    expect(await response.text()).toContain(features.docs ? "/docs" : "# ")
  })

  test("an unknown path is not found, and is looked up again a minute later", async () => {
    for (const path of [
      "/llms.txt/nothing-here",
      "/llms.txt/docs/nothing-here",
      "/docs/nothing-here.md",
    ]) {
      const response = await new Client(WEB).fetch(path)
      expect(response.status, path).toBe(404)
      if (!dev) expect(response.headers.get("cache-control"), path).toContain("s-maxage=60,")
    }
  })
})
