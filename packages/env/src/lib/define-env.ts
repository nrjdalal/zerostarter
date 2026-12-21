import { createEnv } from "@t3-oss/env-core"
import type { z } from "zod"

import { NODE_ENV } from "@/lib/node-env"

type Schema<T extends Record<string, z.ZodType>> = T & { NODE_ENV: typeof NODE_ENV }

export const defineEnv = <T extends Record<string, z.ZodType>>({
  runtime = {},
  server,
}: {
  runtime?: Partial<Record<keyof T & string, string | undefined>>
  server: T
}) => {
  const schema = { ...server, NODE_ENV }
  const runtimeEnv = Object.fromEntries(
    Object.keys(schema).map((key) => [
      key,
      key in runtime ? runtime[key as keyof typeof runtime] : process.env[key],
    ]),
  )
  const env = createEnv({ emptyStringAsUndefined: true, runtimeEnv, server: schema })
  return env as Readonly<{ [K in keyof Schema<T>]: z.output<Schema<T>[K]> }>
}
