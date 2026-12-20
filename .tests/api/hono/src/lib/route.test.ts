import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

const PROBE = `
import { Hono } from "hono"
import { generateSpecs } from "hono-openapi"
import { z } from "zod"
import { route } from "./src/lib/route"

const ok = z.object({ message: z.string().meta({ example: "ok" }) })
const body = z.object({ a: z.string() })

const plain = route({ description: "d", ok, tags: ["T"] })
const sampled = route({ description: "d", ok, sample: "const x = 1", tags: ["T"] })
const withBody = route({ description: "d", json: body, ok, tags: ["T"] })
const all = route({
  description: "d",
  json: body,
  ok,
  query: z.object({ q: z.string() }),
  tags: ["T"],
})

const app = new Hono()
  .get("/a", ...plain, (c) => c.json({ data: { message: "ok" } }))
  .get("/s", ...sampled, (c) => c.json({ data: { message: "ok" } }))
  .post(
    "/b",
    ...route({ description: "d", errors: ["auth", "conflict", "forbidden"], json: body, ok, tags: ["T"] }),
    (c) => c.json({ data: { message: c.req.valid("json").a } }),
  )
const spec = await generateSpecs(app, { documentation: { info: { title: "t", version: "1" } } })
const res = await app.request("/b", {
  body: JSON.stringify({ a: "x" }),
  headers: { "content-type": "application/json" },
  method: "POST",
})
const bad = await app.request("/b", {
  body: JSON.stringify({}),
  headers: { "content-type": "application/json" },
  method: "POST",
})
console.log(JSON.stringify({
  lengths: [plain.length, withBody.length, all.length],
  answer: await res.json(),
  badStatus: bad.status,
  get: spec.paths["/a"].get,
  sampled: spec.paths["/s"].get,
  post: spec.paths["/b"].post,
}))
`

const exec = async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (code !== 0) throw new Error(err)
  return JSON.parse(out)
}

let cached: ReturnType<typeof exec> | undefined
const run = () => (cached ??= exec())

test("route() returns the docs middleware, then one validator per target given", async () => {
  const { lengths } = await run()
  expect(lengths).toEqual([1, 2, 3])
})

test("route() wraps the 200 body in data and documents no error it was not asked for", async () => {
  const { get } = await run()
  expect(Object.keys(get.responses)).toEqual(["200"])
  const schema = get.responses["200"].content["application/json"].schema
  expect(schema.properties.data.properties.message.example).toBe("ok")
  expect(get.tags).toEqual(["T"])
  expect(get.description).toBe("d")
})

test("route() documents the 400 with a validator, and each error named", async () => {
  const { post } = await run()
  expect(Object.keys(post.responses).sort()).toEqual(["200", "400", "401", "403", "409"])
})

test("route() validates its target and hands it to the handler", async () => {
  const { answer, badStatus } = await run()
  expect(answer).toEqual({ data: { message: "x" } })
  expect(badStatus).toBe(400)
})

test("route() carries a sample it is given, and none otherwise", async () => {
  const { get, sampled } = await run()
  expect(get["x-codeSamples"]).toBeUndefined()
  expect(sampled["x-codeSamples"][0].source).toBe(
    'import { apiClient, unwrap } from "@/lib/api/client"\n\nconst x = 1',
  )
})
