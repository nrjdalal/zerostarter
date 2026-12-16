import { AsyncLocalStorage } from "node:async_hooks"

import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "@/schema"
import type { Database } from "@/types"

const current = new AsyncLocalStorage<Database>()

// WHY: a Worker may not reuse one request's socket in the next, so `db` reads the per-request client withDb opened; Bun SQL is not on workerd, and Hyperdrive supports Drizzle over pg alone.
export const db = new Proxy({} as Database, {
  get: (_, key) => {
    const database = current.getStore()
    if (!database) throw new Error("db is read outside withDb, which every Worker request runs in")
    return Reflect.get(database, key)
  },
})

export const withDb = <T>(
  connectionString: string,
  ctx: { waitUntil: (promise: Promise<unknown>) => void },
  run: () => Promise<T>,
) => {
  const pool = new Pool({ connectionString, max: 5 })
  const result = current.run(drizzle({ client: pool, schema }) as unknown as Database, run)
  ctx.waitUntil(result.finally(() => pool.end()))
  return result
}

export * from "@/console"
export * from "@/schema"
export type * from "@/types"
