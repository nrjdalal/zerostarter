import { expect, test } from "bun:test"

import { probe } from "../../../../probe"

const ORGANIZATIONS = `
import { features } from "@packages/config/site"

import { routes } from "./src/index"

const out: Record<string, number> = {}
for (const on of [false, true]) {
  features.organizations = on
  const res = await routes.request("/api/auth/organization/list")
  out[on ? "on" : "off"] = res.status
}
console.log(JSON.stringify(out))
`

test("the organization routes 404 while features.organizations is off, and reach Better Auth while it is on", async () => {
  const { answer } = await probe(ORGANIZATIONS)
  expect(answer.off).toBe(404)
  expect(answer.on).not.toBe(404)
})

const DOCS = `
import { features } from "@packages/config/site"

import { routes } from "./src/index"

const auth = ["/api/auth/open-api/generate-schema", "/api/auth/reference"]
const pages = [...auth, "/api/docs", "/api/openapi.json"]
const status = async (path: string, method = "GET") =>
  (await routes.request(path, { method })).status

features.apiDocs = false
const off = []
for (const page of pages) off.push(await status(page))
for (const page of auth) off.push(await status(page + "/"), await status(page, "HEAD"))
features.apiDocs = true
const on = []
for (const page of pages) on.push(await status(page))
console.log(JSON.stringify({ off, on }))
`

test("the API docs setting covers every docs page", async () => {
  const { answer } = await probe(DOCS)
  expect(answer.off).toEqual(Array(8).fill(404))
  expect(answer.on).toEqual(Array(4).fill(200))
})
