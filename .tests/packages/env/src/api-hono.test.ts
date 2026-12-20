import { describe, expect, test } from "bun:test"

Object.assign(globalThis, { __BUILD_VERSION__: "1.2.3", __GIT_SHA__: "", __VERSION__: "1.2.3" })
Object.assign(process.env, {
  HONO_APP_URL: "http://api.example.com",
  HONO_TRUSTED_ORIGINS: "http://example.com",
  NODE_ENV: "test",
  S3_ACCESS_KEY_ID: "",
  S3_BUCKET: "",
  S3_ENDPOINT: "",
  S3_REGION: "",
  S3_SECRET_ACCESS_KEY: "",
})

describe("api-hono storage vars", () => {
  test("are all optional, an empty string reads as unset, and the region has a default", async () => {
    const { env } = await import("../../../../packages/env/src/api-hono")
    expect(env.S3_ACCESS_KEY_ID).toBeUndefined()
    expect(env.S3_BUCKET).toBeUndefined()
    expect(env.S3_ENDPOINT).toBeUndefined()
    expect(env.S3_REGION).toBe("us-east-1")
    expect(env.S3_SECRET_ACCESS_KEY).toBeUndefined()
  })
})
