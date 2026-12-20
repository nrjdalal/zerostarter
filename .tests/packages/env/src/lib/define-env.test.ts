import { afterEach, describe, expect, test } from "bun:test"

import { z } from "../../../../../packages/env/node_modules/zod"
import { defineEnv } from "../../../../../packages/env/src/lib/define-env"

const KEYS = ["DEFINE_ENV_A", "DEFINE_ENV_B", "DEFINE_ENV_C"]

afterEach(() => {
  for (const key of KEYS) delete process.env[key]
})

describe("defineEnv", () => {
  test("reads every declared key from process.env", () => {
    process.env.DEFINE_ENV_A = "https://a.example.com"
    process.env.DEFINE_ENV_B = "7"
    const env = defineEnv({
      server: { DEFINE_ENV_A: z.url(), DEFINE_ENV_B: z.coerce.number() },
    })
    expect(env.DEFINE_ENV_A).toBe("https://a.example.com")
    expect(env.DEFINE_ENV_B).toBe(7)
  })

  test("a runtime value wins over process.env", () => {
    process.env.DEFINE_ENV_A = "from-process"
    const env = defineEnv({
      runtime: { DEFINE_ENV_A: "from-runtime" },
      server: { DEFINE_ENV_A: z.string() },
    })
    expect(env.DEFINE_ENV_A).toBe("from-runtime")
  })

  test("an empty string reads as undefined", () => {
    process.env.DEFINE_ENV_C = ""
    const env = defineEnv({ server: { DEFINE_ENV_C: z.string().default("fallback") } })
    expect(env.DEFINE_ENV_C).toBe("fallback")
  })

  test("NODE_ENV is always there", () => {
    const env = defineEnv({ server: {} })
    expect(env.NODE_ENV === process.env.NODE_ENV).toBe(true)
  })
})
