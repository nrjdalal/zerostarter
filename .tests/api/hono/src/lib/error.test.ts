import { expect, test } from "bun:test"

import { join } from "pathe"

import { root } from "../../../../root"

const PROBE = `
import { BASE_ERROR_CODES } from "better-auth"
import { APIError } from "better-auth/api"
import { DrizzleQueryError } from "drizzle-orm"
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { z } from "zod"
import { ApiError, errorHandler } from "./src/lib/error"

const taken = new Error('duplicate key value violates unique constraint "user_email_unique"')
const typed = new Error('invalid input syntax for type uuid: "typed-value"')
const range = new Error('value "9990001" is out of range for type integer')
const single = new Error("no such value: 'typed-single'")
const inner = new Error('invalid input syntax for type integer: "7"typed-inside\\nparams: typed-after"7"')
const query = 'insert into "account" values ($1, $2)'
const planted: [string, unknown][] = [
  ["object", { reason: "boom" }],
  ["string", "boom"],
  ["type", new TypeError("undefined is not an object (evaluating 'a.b')")],
  ["query", new DrizzleQueryError(query, ["ada@example.com", "a-token\\n    at secret"], taken)],
  ["nested", new APIError("INTERNAL_SERVER_ERROR", { cause: new DrizzleQueryError(query, ["a-token"], typed) })],
  ["wordless", new APIError("BAD_GATEWAY")],
  ["several", new AggregateError([Object.assign(new Error(), { code: "ECONNREFUSED" })])],
  ["plain-cause", new Error("no answer", { cause: { code: "EPIPE", sent: "typed-value" } })],
  ["parse", z.object({ rows: z.array(z.number()) }).safeParse({ rows: ["typed-value"] }).error],
  ["range", new DrizzleQueryError(query, [], range)],
  ["single", new DrizzleQueryError(query, [], single)],
  ["inner", new DrizzleQueryError(query, [], inner)],
  ["ours", new ApiError(409, "CONFLICT", "Already on the list: @example.com.")],
  ...[400, 401, 403, 404, 413, 429, 503].map((status) => [
    "http-" + status,
    new HTTPException(status as 400, { message: "Malformed JSON in request body" }),
  ] as [string, unknown]),
  ...Object.values(BASE_ERROR_CODES).map(({ code, message }) => [code, new APIError("BAD_REQUEST", { code, message })] as [string, unknown]),
]
const app = new Hono()
for (const [path, error] of planted) app.get("/" + path, () => { throw error })
app.onError(errorHandler)
const out: Record<string, unknown> = {}
for (const [path] of planted) {
  const res = await app.request("/" + path)
  const { error } = await res.json()
  out[path] = [res.status, error.code, error.message]
}
console.log(JSON.stringify(out))
`

const OUR_FAULT = [500, "INTERNAL_SERVER_ERROR", "Something went wrong. Try again."]

test("a person reads only our sentences, and the log keeps each unknown error without the values of its query", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: join(root, "api/hono"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "local",
      SKIP_ENV_VALIDATION: "true",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, log, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  expect(code, log).toBe(0)
  const { ours, ...answers } = JSON.parse(out)
  expect(ours).toEqual([409, "CONFLICT", "Already on the list: @example.com."])
  const https = {
    "http-400": [400, "BAD_REQUEST", "Some details are wrong. Check them."],
    "http-401": [401, "UNAUTHORIZED", "You are signed out. Sign in again."],
    "http-403": [403, "FORBIDDEN", "Your role does not allow this."],
    "http-404": [404, "NOT_FOUND", "Not found. Check the address."],
    "http-413": [413, "ERROR", "Something went wrong. Try again."],
    "http-429": [429, "TOO_MANY_REQUESTS", "Too many tries. Wait a minute."],
    "http-503": [503, "ERROR", "Something went wrong. Try again."],
    parse: [400, "VALIDATION_ERROR", "Some details are wrong. Check them."],
  }
  expect(Object.keys(answers).length).toBeGreaterThan(50)
  expect(answers).toEqual({
    ...Object.fromEntries(Object.keys(answers).map((path) => [path, OUR_FAULT])),
    ...https,
  })

  for (const reason of [
    "boom",
    "undefined is not an object",
    'insert into "account" values ($1, $2)',
    'caused by Error: duplicate key value violates unique constraint "user_email_unique"',
    "invalid input syntax for type uuid",
    "caused by Error: no such value",
    "APIError: BAD_GATEWAY",
    "caused by Error: ECONNREFUSED",
    "caused by EPIPE",
    "ZodError: rows.0 invalid_type",
    "Malformed JSON in request body",
  ])
    expect(log).toContain(reason)
  for (const line of [
    "invalid input syntax for type integer",
    "value is out of range for type integer",
  ])
    expect(log.split("\n")).toContain("caused by Error: " + line)
  // WHY: an error with no reason at all still shows its name and where it was thrown.
  expect(log).toMatch(/^Error\n +at /m)
  for (const value of [
    "ada@example.com",
    "a-token",
    "at secret",
    "typed-",
    "9990001",
    "Already on",
  ])
    expect(log).not.toContain(value)
})
