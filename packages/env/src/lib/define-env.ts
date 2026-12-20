import { createEnv } from "@t3-oss/env-core"
import type { z } from "zod"

import { NODE_ENV } from "@/lib/node-env"

type Server = Record<string, z.ZodType>

export const defineEnv = <T extends Server>({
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
  return createEnv({ emptyStringAsUndefined: true, runtimeEnv, server: schema })
}
