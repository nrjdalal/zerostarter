import { expect, test } from "bun:test"

import { db, withDb } from "../../../../packages/db/src/worker"

const URL = "postgres://user:pass@127.0.0.1:9/none"

test("db reads only inside withDb, so a Worker never touches another request's client", () => {
  expect(() => db.select).toThrow("outside withDb")
})

test("each request gets its own client, and its pool ends through waitUntil", async () => {
  const waited: Promise<unknown>[] = []
  const ctx = { waitUntil: (promise: Promise<unknown>) => void waited.push(promise) }
  const clients = await Promise.all(
    [0, 1].map(() =>
      withDb(URL, ctx, async () => {
        await Bun.sleep(1)
        return Reflect.get(db, "$client")
      }),
    ),
  )
  expect(clients[0]).toBeDefined()
  expect(clients[0]).not.toBe(clients[1])
  expect(waited).toHaveLength(2)
  await Promise.all(waited)
})
