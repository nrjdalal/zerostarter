import { afterAll, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"

import { join } from "pathe"

Object.assign(process.env, {
  HONO_APP_URL: "http://api.example.com",
  HONO_TRUSTED_ORIGINS: "http://example.com",
  NODE_ENV: "test",
})

const { missingFileAsNull, pickStorageAdapter } =
  await import("../../../../packages/files/src/index")
const { Files, FilesError } = await import("../../../../packages/files/node_modules/files-sdk")
const { fs } = await import("../../../../packages/files/node_modules/files-sdk/dist/fs")

const base = {
  HONO_APP_URL: "http://api.example.com",
  NODE_ENV: "local" as const,
  S3_ACCESS_KEY_ID: undefined,
  S3_BUCKET: undefined,
  S3_ENDPOINT: undefined,
  S3_REGION: "us-east-1",
  S3_SECRET_ACCESS_KEY: undefined,
}
const s3 = { S3_ACCESS_KEY_ID: "id", S3_BUCKET: "b", S3_SECRET_ACCESS_KEY: "secret" }
const pick = (vars: Partial<Parameters<typeof pickStorageAdapter>[0]>) =>
  pickStorageAdapter({ ...base, ...vars })

describe("pickStorageAdapter", () => {
  test("takes the bucket when it and both keys are set, signing nothing from AWS_*", async () => {
    const before = process.env.AWS_SESSION_TOKEN
    process.env.AWS_SESSION_TOKEN = "ambient-token"
    const adapter = pick({ ...s3, S3_ENDPOINT: "https://r2.example.com" })
    const url = new URL(await new Files({ adapter: adapter! }).url("a.webp"))
    if (before === undefined) delete process.env.AWS_SESSION_TOKEN
    else process.env.AWS_SESSION_TOKEN = before

    expect(url.origin + url.pathname).toBe("https://r2.example.com/b/a.webp")
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600")
    expect(url.searchParams.get("X-Amz-Security-Token")).toBeNull()
  })

  test("takes the local disk in local dev, and nothing elsewhere", () => {
    expect(pick({ NODE_ENV: "local" })?.name).toBe("fs")
    expect(pick({ NODE_ENV: "local", ...s3, S3_BUCKET: undefined })?.name).toBe("fs")
    expect(pick({ NODE_ENV: "production" })).toBeNull()
  })
})

describe("the local disk", () => {
  let dir: string
  afterAll(() => rm(dir, { force: true, recursive: true }))

  test("refuses a key that climbs out of its folder", async () => {
    dir = await mkdtemp(join(tmpdir(), "storage-"))
    const files = new Files({ adapter: fs({ root: join(dir, "root") }) })
    await expect(files.upload("../escape", "x")).rejects.toThrow()
    expect(await Bun.file(join(dir, "escape")).exists()).toBeFalse()
  })
})

describe("missingFileAsNull", () => {
  test.each(["ENOENT", "NoSuchKey"])("reads a missing object (%s) as null", (code) => {
    expect(missingFileAsNull(new FilesError("NotFound", "x", { code }))).toBeNull()
  })

  test.each([
    ["a missing bucket", new FilesError("NotFound", "x", { code: "NoSuchBucket" })],
    ["a NotFound with no cause", new FilesError("NotFound", "x")],
    ["another error", new Error("x")],
  ] as const)("throws %s on", (_, error) => {
    expect(() => missingFileAsNull(error)).toThrow(error)
  })
})
