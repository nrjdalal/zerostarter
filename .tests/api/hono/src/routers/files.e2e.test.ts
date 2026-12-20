import { afterAll, beforeAll, describe, expect, test } from "bun:test"

// WHY: the api's own sharp, resolved by path, since the suite's root has none of its own
import sharp from "../../../../../api/hono/node_modules/sharp"
import { API, Client, enabled, signInAsAgent, signOut, WEB } from "../../../../stack"

// WHY: the ten uploads a user may make in ten minutes are spent across these tests, so the last one reads the limit

const FILES = "/api/v1/files"

describe.skipIf(!enabled)("api/hono/src/routers/files.ts", () => {
  let agent: Client

  const upload = (content: BlobPart, type = "image/png", preset = "user-avatar") => {
    const body = new FormData()
    body.set("file", new File([content], "avatar.png", { type }))
    body.set("preset", preset)
    return agent.fetch(FILES, { body, headers: { origin: WEB }, method: "POST" })
  }
  const remove = (id: string) =>
    agent.fetch(`${FILES}/${id}`, { headers: { origin: WEB }, method: "DELETE" })
  const png = () =>
    sharp({ create: { background: "#c00", channels: 3, height: 32, width: 32 } })
      .png()
      .toBuffer()
  // WHY: this read also refreshes the cached session cookie
  const userImage = async () => {
    const { body } = await agent.json<{ user: { image: string | null } }>(
      "/api/auth/get-session?disableCookieCache=true",
    )
    return body.user.image
  }
  const setImage = (id: string) =>
    agent.send("POST", "/api/auth/update-user", { image: `${API}${FILES}/${id}` })
  const headOf = (id: string) => new Client(API).fetch(`${FILES}/${id}`, { method: "HEAD" })
  const statusOf = async (id: string) => (await headOf(id)).status
  const until = async (id: string, expected: number) => {
    for (let attempt = 0; attempt < 200; attempt++) {
      if ((await statusOf(id)) === expected) return true
      await Bun.sleep(50)
    }
    return false
  }
  const idOf = async (response: Response) => {
    expect(response.status).toBe(202)
    return ((await response.json()) as { data: { id: string } }).data.id
  }
  const published = async () => {
    const id = await idOf(await upload(await png()))
    expect(await until(id, 200)).toBeTrue()
    return id
  }

  beforeAll(async () => {
    agent = await signInAsAgent()
    await agent.send("POST", "/api/auth/update-user", { image: null })
  })

  afterAll(async () => {
    await signOut(agent)
  })

  test("refuses a visitor", async () => {
    const response = await new Client(API).fetch(`${FILES}/${crypto.randomUUID()}`, {
      headers: { origin: WEB },
      method: "DELETE",
    })
    expect(response.status).toBe(401)
  })

  test("refuses an unknown preset", async () => {
    expect((await upload(await png(), "image/png", "user-banner")).status).toBe(400)
  })

  test("refuses a file over 4 MB", async () => {
    expect((await upload(new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413)
  })

  test("refuses an SVG sent as a PNG, judged by its bytes", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
    expect((await upload(svg, "image/png")).status).toBe(415)
  })

  test("refuses a GIF sent as a PNG, judged by its bytes", async () => {
    const gif = await sharp({ create: { background: "#c00", channels: 3, height: 8, width: 8 } })
      .gif()
      .toBuffer()
    expect((await upload(gif, "image/png")).status).toBe(415)
  })

  test("never gives a URL to a file the resize cannot read", async () => {
    const id = await idOf(await upload(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])))
    await Bun.sleep(500)
    expect(await statusOf(id)).toBe(404)
  })

  test("serves a processed file, and lets its owner set it as their image", async () => {
    // WHY: large, so the first poll lands while it is still resizing
    const large = await sharp({
      create: { background: "#c00", channels: 3, height: 6000, width: 6000 },
    })
      .png()
      .toBuffer()
    // WHY: a PNG sent as an SVG, which its bytes judge
    const id = await idOf(await upload(large, "image/svg+xml"))
    const early = await headOf(id)
    expect(early.status).toBe(404)
    expect(early.headers.get("cache-control")).toBe("no-store")
    expect((await setImage(id)).status).toBe(400)
    expect(await until(id, 200)).toBeTrue()
    const ready = await headOf(id)
    expect(ready.headers.get("cache-control")).toBe("public, max-age=31536000, immutable")
    expect(Number(ready.headers.get("content-length"))).toBeGreaterThan(0)
    const read = await new Client(API).fetch(`${FILES}/${id}`)
    expect(read.headers.get("content-type")).toBe("image/webp")
    expect(read.headers.get("cache-control")).toBe("public, max-age=31536000, immutable")
    expect(read.headers.get("cross-origin-resource-policy")).toBe("cross-origin")
    expect(read.headers.get("x-content-type-options")).toBe("nosniff")
    expect((await sharp(await read.bytes()).metadata()).width).toBe(256)
    // WHY: a client that names no type reads WebP, and one whose Accept lists AVIF reads AVIF
    expect(read.headers.get("vary")).toContain("Accept")
    const avif = await new Client(API).fetch(`${FILES}/${id}`, {
      headers: { accept: "image/avif,image/webp,*/*" },
    })
    expect(avif.headers.get("content-type")).toBe("image/avif")
    expect(avif.headers.get("vary")).toContain("Accept")
    expect((await sharp(await avif.bytes()).metadata()).compression).toBe("av1")
    const webp = await new Client(API).fetch(`${FILES}/${id}`, {
      headers: { accept: "image/webp" },
    })
    expect(webp.headers.get("content-type")).toBe("image/webp")
    expect((await setImage(id)).status).toBe(200)
    expect(await userImage()).toBe(`${API}${FILES}/${id}`)

    const path = `${FILES}/private/${id}`
    const own = await agent.fetch(path)
    expect(own.status).toBe(200)
    expect(own.headers.get("cache-control")).toBe("private, no-store")
    expect((await new Client(API).fetch(path)).status).toBe(401)
    const ownHead = await agent.fetch(path, { method: "HEAD" })
    expect(ownHead.status).toBe(200)
    expect(ownHead.headers.get("cache-control")).toBe("private, no-store")
    expect((await agent.fetch(`${FILES}/private/${crypto.randomUUID()}`)).status).toBe(404)
  })

  test("a new upload replaces the old one and moves the image, and a delete clears it", async () => {
    const first = (await userImage())!.split("/").at(-1)!
    const second = await published()
    expect(await until(first, 404)).toBeTrue()
    expect(await userImage()).toBe(`${API}${FILES}/${second}`)
    expect((await setImage(first)).status).toBe(400)

    expect((await remove(second)).status).toBe(200)
    expect(await userImage()).toBeNull()
    expect(await statusOf(second)).toBe(404)
    for (const accept of ["image/avif", "image/webp"])
      expect(
        (await new Client(API).fetch(`${FILES}/${second}`, { headers: { accept } })).status,
      ).toBe(404)
    expect((await remove(second)).status).toBe(404)
  })

  test("update-user refuses an image from anywhere else", async () => {
    const { status } = await agent.send("POST", "/api/auth/update-user", {
      image: "https://tracker.example.com/pixel.gif",
    })
    expect(status).toBe(400)
    expect(await userImage()).toBeNull()
  })

  test("update-user refuses a file that is not the user's", async () => {
    expect((await setImage(crypto.randomUUID())).status).toBe(400)
    expect(await userImage()).toBeNull()
  })

  test("answers an unknown id with a 404 nothing may keep", async () => {
    const response = await new Client(API).fetch(`${FILES}/${crypto.randomUUID()}`)
    expect(response.status).toBe(404)
    expect(response.headers.get("cache-control")).toBe("no-store")
  })

  test.each(["private", "user-avatar", "nobody", "01990001-0000-7000-8000-000000000000"])(
    "asks a visitor to sign in at %s, which is no file id",
    async (name) => {
      expect((await new Client(API).fetch(`${FILES}/${name}`)).status).toBe(401)
    },
  )

  test("limits how often one user uploads under a preset", async () => {
    let status = 0
    for (let attempt = 0; attempt < 11 && status !== 429; attempt++) {
      status = (await upload("<svg/>")).status
    }
    expect(status).toBe(429)
  })
})
