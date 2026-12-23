import { expect, test } from "bun:test"

import { API, Client, enabled, normalize } from "../../../stack"

// WHY: a project's first route changes this snapshot, so the file stays in the starter, and the tests a project gets are in index.e2e.test.ts
test.skipIf(!enabled)("the OpenAPI document is the contract", async () => {
  const { status, body } = await new Client(API).json<{ openapi: string; paths: object }>(
    "/api/openapi.json",
  )
  expect(status).toBe(200)
  expect(Object.keys(body.paths).length).toBeGreaterThan(5)
  expect(normalize(body)).toMatchSnapshot()
})
