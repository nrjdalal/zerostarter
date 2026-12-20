import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"

import { join } from "pathe"

import {
  assertKey,
  createLocalStorage,
  createS3Storage,
  createStorage,
} from "../../../../packages/storage/src/index"
import type { Storage } from "../../../../packages/storage/src/index"

const bytes = new TextEncoder().encode("fake image")
const text = async (storage: Storage, key: string) => {
  const file = await storage.get(key)
  return file && { ...file, body: await new Response(file.body).text() }
}

describe("assertKey", () => {
  test("takes a server-built key", () => {
    expect(assertKey("avatars/user_1/0199-ab.webp")).toBe("avatars/user_1/0199-ab.webp")
  })

  test.each([
    "",
    "/etc/passwd",
    "a/../b",
    "..",
    "a//b",
    "a/",
    "a\\b",
    "a/%2e%2e/b",
    "a?x=1",
    ".env",
  ])("refuses %p", (key) => {
    expect(() => assertKey(key)).toThrow("Invalid storage key")
  })
})

describe("createStorage", () => {
  const local = { baseUrl: "http://api.test/files", dir: "unused" }
  const s3 = { accessKeyId: "id", bucket: "b", region: "auto", secretAccessKey: "secret" }

  test("signs for S3 when the bucket and both keys are set", async () => {
    const storage = createStorage({ ...s3, endpoint: "https://r2.test" }, local)
    expect(await storage?.url("a.webp")).toStartWith("https://r2.test/b/a.webp?")
  })

  test("defaults to the AWS endpoint of the region", async () => {
    const storage = createStorage({ ...s3, region: "eu-west-1" })
    expect(await storage?.url("a.webp")).toStartWith("https://s3.eu-west-1.amazonaws.com/b/a.webp?")
  })

  test.each(["accessKeyId", "bucket", "secretAccessKey"] as const)(
    "uses the local store without %s, and none without a local store",
    async (missing) => {
      const config = { ...s3, [missing]: undefined }
      expect(await createStorage(config, local)?.url("a.webp")).toBe("http://api.test/files/a.webp")
      expect(createStorage(config)).toBeNull()
    },
  )
})

describe("local storage", () => {
  let dir: string
  let storage: Storage
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "storage-"))
    storage = createLocalStorage({ baseUrl: "http://api.test/files", dir })
  })
  afterAll(() => rm(dir, { force: true, recursive: true }))

  test("round-trips put, get and delete", async () => {
    await storage.put("avatars/u/1.webp", bytes, "image/webp")
    expect(await text(storage, "avatars/u/1.webp")).toEqual({
      body: "fake image",
      size: bytes.length,
      type: "image/webp",
    })
    await storage.delete("avatars/u/1.webp")
    expect(await storage.get("avatars/u/1.webp")).toBeNull()
    await storage.delete("avatars/u/1.webp")
  })

  test("refuses a key that climbs out of its folder", async () => {
    await expect(storage.put("../escape", bytes, "text/plain")).rejects.toThrow("Invalid")
    await expect(storage.get("../escape")).rejects.toThrow("Invalid")
  })
})

describe("S3 storage", () => {
  const objects = new Map<string, { body: Uint8Array<ArrayBuffer>; type: string }>()
  const requests: Request[] = []
  const ambient = {
    AWS_ACCESS_KEY_ID: "ambient-id",
    AWS_BUCKET: "ambient-bucket",
    AWS_ENDPOINT: "http://ambient.invalid",
    AWS_REGION: "ambient-region",
    AWS_SECRET_ACCESS_KEY: "ambient-secret",
    AWS_SESSION_TOKEN: "ambient-token",
  }
  const before = Object.fromEntries(Object.keys(ambient).map((name) => [name, process.env[name]]))
  let server: ReturnType<typeof Bun.serve>
  let storage: Storage

  const missing = (code: string) =>
    new Response(`<Error><Code>${code}</Code></Error>`, { status: 404 })

  beforeAll(() => {
    Object.assign(process.env, ambient)
    server = Bun.serve({
      fetch: async (request) => {
        requests.push(request.clone())
        const { pathname } = new URL(request.url)
        if (!pathname.startsWith("/bucket/")) return missing("NoSuchBucket")
        if (request.method === "PUT") {
          const type = request.headers.get("content-type") ?? ""
          objects.set(pathname, { body: await request.bytes(), type })
          return new Response(null)
        }
        if (request.method === "DELETE") {
          objects.delete(pathname)
          return new Response(null, { status: 204 })
        }
        const object = objects.get(pathname)
        if (!object) return missing("NoSuchKey")
        return new Response(object.body, { headers: { "content-type": object.type } })
      },
      port: 0,
    })
    storage = createS3Storage({
      accessKeyId: "explicit-id",
      bucket: "bucket",
      endpoint: server.url.origin,
      region: "auto",
      secretAccessKey: "explicit-secret",
    })
  })

  afterAll(async () => {
    await server.stop(true)
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  test("round-trips put, get and delete", async () => {
    await storage.put("avatars/u/1.webp", bytes, "image/webp")
    expect(await text(storage, "avatars/u/1.webp")).toEqual({
      body: "fake image",
      size: bytes.length,
      type: "image/webp",
    })
    await storage.delete("avatars/u/1.webp")
    expect(await storage.get("avatars/u/1.webp")).toBeNull()
  })

  test("signs with the given keys and nothing from AWS_*", async () => {
    requests.length = 0
    await storage.put("a.txt", bytes, "text/plain")
    const [request] = requests
    expect(request.url).toBe(`${server.url.origin}/bucket/a.txt`)
    expect(request.headers.get("authorization")).toContain("Credential=explicit-id/")
    expect(request.headers.get("authorization")).toContain("/auto/s3/aws4_request")
    expect(request.headers.get("x-amz-security-token")).toBeNull()

    const signed = new URL(await storage.url("a.txt"))
    expect(signed.searchParams.get("X-Amz-Expires")).toBe("600")
    expect(signed.searchParams.get("X-Amz-Security-Token")).toBeNull()
    expect(signed.searchParams.get("X-Amz-Signature")).toBeString()
  })

  test("serves a signed URL's object, with its expiry as asked", async () => {
    await storage.put("a.txt", bytes, "text/plain")
    const url = await storage.url("a.txt", { expiresIn: 60 })
    expect(new URL(url).searchParams.get("X-Amz-Expires")).toBe("60")
    expect(await (await fetch(url)).text()).toBe("fake image")
  })

  test("throws what the bucket refuses", async () => {
    const wrong = createS3Storage({
      accessKeyId: "id",
      bucket: "absent",
      endpoint: server.url.origin,
      region: "auto",
      secretAccessKey: "secret",
    })
    const refusal = { cause: { code: "NoSuchBucket" } }
    await expect(wrong.get("a.txt")).rejects.toMatchObject(refusal)
    await expect(wrong.put("a.txt", bytes, "text/plain")).rejects.toMatchObject(refusal)
    await expect(wrong.delete("a.txt")).rejects.toMatchObject(refusal)
  })
})
