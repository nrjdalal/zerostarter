import { describe, expect, test } from "bun:test"
import { join } from "node:path"

import { scan } from "../../../../glob"

const root = join(import.meta.dir, "../../../../..")
const src = "api/hono/src"

const sources = async () => {
  const found: Record<string, string> = {}
  for await (const path of scan(`${src}/**/*.ts`, root)) {
    if (path !== `${src}/lib/error.ts`) found[path] = await Bun.file(join(root, path)).text()
  }
  return found
}

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0

describe("API errors are thrown as ApiError and shaped by errorHandler", () => {
  test("only the not-found and rate-limit handlers return jsonError, since a handler must return its response", async () => {
    const returns: Record<string, number> = {}
    for (const [path, text] of Object.entries(await sources())) {
      const n = count(text, /\bjsonError\(/g)
      if (n) returns[path] = n
    }
    expect(returns).toEqual({
      [`${src}/index.ts`]: 1,
      [`${src}/middlewares/rate-limiter.ts`]: 1,
    })
  })

  test("no file outside lib/error.ts throws a bare HTTPException", async () => {
    const throws = Object.entries(await sources())
      .filter(([, text]) => /new HTTPException\(/.test(text))
      .map(([path]) => path)
    expect(throws).toEqual([])
  })
})
