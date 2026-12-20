import { afterAll, beforeAll, describe, expect, test } from "bun:test"

// WHY: the api's own sharp, resolved by path, since the suite's root has none of its own
import sharp from "../../../../../api/hono/node_modules/sharp"
import { API, Client, enabled, signInAsAgent, signOut, WEB } from "../../../../stack"

// WHY: the ten writes a user may make in ten minutes are spent across these tests, so the last one reads the limit

const PATH = "/api/v1/profile/avatar"

describe.skipIf(!enabled)("api/hono/src/routers/profile.ts", () => {
  let agent: Client

  const upload = (content: BlobPart, type = "image/png") => {
    const body = new FormData()
    body.set("file", new File([content], "avatar.png", { type }))
    return agent.fetch(PATH, { body, headers: { origin: WEB }, method: "PUT" })
  }
  const png = () =>
    sharp({ create: { background: "#c00", channels: 3, height: 32, width: 32 } })
      .png()
      .toBuffer()
  const imageOf = async (response: Response) =>
    ((await response.json()) as { data: { image: string } }).data.image
  const sessionImage = async () => {
    const { body } = await agent.json<{ data: { image: string | null } }>("/api/v1/user")
    return body.data.image
  }

  beforeAll(async () => {
    agent = await signInAsAgent()
  })

  afterAll(async () => {
    await signOut(agent)
  })

  test("refuses a visitor", async () => {
    const response = await new Client(API).fetch(PATH, {
      headers: { origin: WEB },
      method: "DELETE",
    })
    expect(response.status).toBe(401)
  })

  test("refuses a file over 4 MB", async () => {
    const response = await upload(new Uint8Array(4 * 1024 * 1024 + 1))
    expect(response.status).toBe(413)
  })

  test("refuses bytes that are no image, whatever the type says", async () => {
    const response = await upload("<svg/>")
    expect(response.status).toBe(415)
  })

  test("stores a WebP, sets it on the user, and serves it publicly", async () => {
    const response = await upload(await png())
    expect(response.status).toBe(200)
    expect(response.headers.getSetCookie().join()).toContain("session")
    const image = await imageOf(response)
    expect(new URL(image).pathname).toMatch(/^\/api\/files\/avatars\/\w+\/[0-9a-f-]+\.webp$/)
    expect(await sessionImage()).toBe(image)

    const read = await new Client(API).fetch(new URL(image).pathname)
    expect(read.status).toBe(200)
    expect(read.headers.get("content-type")).toBe("image/webp")
    expect(read.headers.get("cache-control")).toBe("public, max-age=31536000, immutable")
    expect(read.headers.get("cross-origin-resource-policy")).toBe("cross-origin")
    expect(read.headers.get("x-content-type-options")).toBe("nosniff")
    expect((await sharp(await read.bytes()).metadata()).width).toBe(256)
  })

  test("a second upload deletes the first, and a removal deletes the second", async () => {
    const first = await imageOf(await upload(await png()))
    const second = await imageOf(await upload(await png()))
    const visitor = new Client(API)
    expect((await visitor.fetch(new URL(first).pathname)).status).toBe(404)
    expect((await visitor.fetch(new URL(second).pathname)).status).toBe(200)

    const removed = await agent.fetch(PATH, { headers: { origin: WEB }, method: "DELETE" })
    expect(removed.status).toBe(200)
    expect(await sessionImage()).toBeNull()
    expect((await visitor.fetch(new URL(second).pathname)).status).toBe(404)
  })

  test("update-user refuses an image from anywhere else", async () => {
    const { status } = await agent.send("POST", "/api/auth/update-user", {
      image: "https://tracker.example.com/pixel.gif",
    })
    expect(status).toBe(400)
    expect(await sessionImage()).toBeNull()
  })

  test("update-user refuses another user's avatar", async () => {
    const { status } = await agent.send("POST", "/api/auth/update-user", {
      image: `${API}/api/files/avatars/another-user/0199-ab.webp`,
    })
    expect(status).toBe(400)
    expect(await sessionImage()).toBeNull()
  })

  test.each([
    "/api/files/avatars/nobody/0199.webp",
    "/api/files/avatars/nobody/0199.png",
    "/api/files/avatars/%2e%2e/0199.webp",
    "/api/files/other/nobody/0199.webp",
  ])("reads nothing at %s", async (path) => {
    expect((await new Client(API).fetch(path)).status).toBe(404)
  })

  test("limits how often one user writes", async () => {
    let status = 0
    for (let attempt = 0; attempt < 11 && status !== 429; attempt++) {
      status = (await upload("<svg/>")).status
    }
    expect(status).toBe(429)
  })
})
