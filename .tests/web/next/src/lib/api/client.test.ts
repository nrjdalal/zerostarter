import { describe, expect, test } from "bun:test"
import { join } from "node:path"

import { scan } from "../../../../../glob"

const root = join(import.meta.dir, "../../../../../..")
const src = "web/next/src"

describe("web code reaches the api through lib/api/client", () => {
  test("no file outside lib/ builds an api url from config by hand", async () => {
    const found: string[] = []
    for await (const path of scan(`${src}/**/*.{ts,tsx}`, root)) {
      if (path.startsWith(`${src}/lib/`)) continue
      const text = await Bun.file(join(root, path)).text()
      if (/config\.api\.\w+[^`\n]*\}\/api\//.test(text)) found.push(path)
    }
    expect(found).toEqual([])
  })
})
