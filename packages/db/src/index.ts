import { env } from "@packages/env/db"
import { SQL } from "bun"
import { drizzle } from "drizzle-orm/bun-sql"

import * as schema from "@/schema"
import type { Database } from "@/types"

declare global {
  var db: Database
}

const production = env.NODE_ENV === "production"

const connect = () => {
  const client = new SQL(env.POSTGRES_URL, {
    connectionTimeout: 10,
    idleTimeout: 30,
    maxLifetime: 0,
    ...(production && { tls: { rejectUnauthorized: true } }),
  })
  return drizzle({ client, schema })
}

export const db: Database = production ? connect() : (global.db ??= connect())

export * from "@/console"
export * from "@/log-error"
export * from "@/schema"
export type * from "@/types"
