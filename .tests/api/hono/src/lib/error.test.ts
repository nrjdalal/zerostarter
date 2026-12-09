import { describe, expect, test } from "bun:test"

import { join } from "pathe"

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

const NON_ERROR_PROBE = `
import { Hono } from "hono"
import { errorHandler } from "./src/lib/error"

const app = new Hono()
  .get("/object", () => {
    throw { reason: "boom" }
  })
  .get("/string", () => {
    throw "boom"
  })
app.onError(errorHandler)
const out: Record<string, unknown> = {}
for (const path of ["/object", "/string"]) {
  try {
    const res = await app.request(path)
    out[path] = { body: await res.json(), status: res.status }
  } catch (thrown) {
    out[path] = { thrown: String(thrown) }
  }
}
console.log(JSON.stringify(out))
`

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

  test("a thrown value that is not an Error still gets the 500 envelope", async () => {
    const proc = Bun.spawn([process.execPath, "-e", NON_ERROR_PROBE], {
      cwd: join(root, "api/hono"),
      env: {
        ...process.env,
        BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
        NODE_ENV: "test",
        SKIP_ENV_VALIDATION: "true",
      },
      stderr: "pipe",
      stdout: "pipe",
    })
    const [out, err, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    expect(err).toBe("")
    expect(code).toBe(0)
    const envelope = {
      body: { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal Server Error" } },
      status: 500,
    }
    expect(JSON.parse(out)).toEqual({ "/object": envelope, "/string": envelope })
  })

  test("no file outside lib/error.ts throws a bare HTTPException", async () => {
    const throws = Object.entries(await sources())
      .filter(([, text]) => /new HTTPException\(/.test(text))
      .map(([path]) => path)
    expect(throws).toEqual([])
  })
})
