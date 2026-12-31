import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../../../root"
import {
  AGENT_EMAIL,
  API,
  Client,
  enabled,
  openDisposable,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_ID,
  seedUser,
  signInAs,
  signInAsAgent,
  signOut,
  WEB,
} from "../../../../stack"

// WHY: The files API in api/hono/src/routers/files.ts on a running stack with a folder for uploads: a picture is stored as AVIF and WebP, set on the user and read back by anyone; a new one removes the last; a person deletes only their own. No request here sends an Origin or anything only a browser has, as a phone app would not.

const sharp = createRequire(fromRoot("api/hono/package.json"))("sharp")

const FILE_ID = "3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f"

type Uploaded = { data: { id: string }; error: { code: string; message: string } }

const photo = (width: number, height: number): Promise<BlobPart> =>
  sharp({
    create: {
      background: "#000",
      channels: 3,
      height,
      noise: { mean: 128, sigma: 12, type: "gaussian" },
      width,
    },
  })
    .jpeg()
    .toBuffer()

describe.skipIf(!enabled)("api/hono/src/routers/files.ts", () => {
  let agent: Client

  const upload = (client: Client, bytes: BlobPart, preset = "user-avatar") => {
    const body = new FormData()
    body.set("preset", preset)
    body.set("file", new Blob([bytes]), "me")
    return client.json<Uploaded>("/api/v1/files", { body, method: "POST" })
  }
  const read = (id: string, accept: string) =>
    fetch(`${API}/api/v1/files/${id}`, { headers: { accept } })
  const image = async () =>
    (await agent.json<{ data: { image: string | null } }>("/api/v1/user")).body.data.image

  beforeAll(async () => {
    agent = await signInAsAgent()
  })

  afterAll(async () => {
    await signOut(agent)
  })

  test("a photo straight from a phone and a small one are stored the same, and the last one goes", async () => {
    const ids: string[] = []
    for (const bytes of [await photo(4032, 3024), await photo(400, 300)]) {
      const { body, status } = await upload(agent, bytes)
      expect(status).toBe(200)
      const { id } = body.data
      ids.push(id)
      expect(await image()).toBe(`/api/v1/files/${id}`)
      for (const [accept, type] of [
        ["image/avif,image/webp,*/*;q=0.8", "image/avif"],
        ["image/webp,*/*;q=0.8", "image/webp"],
        ["*/*", "image/webp"],
      ]) {
        const response = await read(id, accept!)
        expect(response.status).toBe(200)
        expect(response.headers.get("content-type")).toBe(type!)
        expect(response.headers.get("vary")).toContain("Accept")
        expect(response.headers.get("x-content-type-options")).toBe("nosniff")
        const { height, width } = await sharp(await response.bytes()).metadata()
        expect({ height, width }).toEqual({ height: 256, width: 256 })
      }
    }
    expect((await read(ids[0]!, "*/*")).status).toBe(404)
  })

  test("a file that is not a picture, one too large and an unknown preset are refused, and the picture stays", async () => {
    const before = await image()
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
    expect((await upload(agent, svg)).status).toBe(400)
    for (const size of [4 * 1024 * 1024 + 1, 5 * 1024 * 1024]) {
      const { body, status } = await upload(agent, "a".repeat(size))
      expect(status).toBe(413)
      expect(body.error.message).toBe("The file is too large.")
    }
    expect((await upload(agent, "a", "nope")).status).toBe(400)
    expect(await image()).toBe(before)
  })

  test("an upload is taken only from the app's own addresses", async () => {
    const post = async (origin: string) =>
      (await agent.fetch("/api/v1/files", { headers: { origin }, method: "POST" })).status
    expect(await post("https://example.com")).toBe(403)
    for (const origin of [API, WEB]) expect(await post(origin)).toBe(400)
  })

  test("an anonymous caller cannot upload or delete", async () => {
    const anonymous = new Client(API)
    expect((await upload(anonymous, "a")).status).toBe(401)
    const id = (await image())!.split("/").at(-1)
    const { status } = await anonymous.json(`/api/v1/files/${id}`, { method: "DELETE" })
    expect(status).toBe(401)
  })

  test("a profile update refuses the path of an upload", async () => {
    const path = await image()
    const { status } = await agent.send("POST", "/api/auth/update-user", { image: path })
    expect(status).toBe(400)
    expect(await image()).toBe(path)
  })

  test.skipIf(!POSTGRES_URL)(
    "a replaced picture, a deleted one and a deleted account's all leave the storage",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      const keys: string[] = []
      try {
        const person = await signInAs(sql, SEEDED_ID)
        await person.json("/api/auth/get-session?disableCookieCache=true")
        const store = async () => {
          const { id } = (await upload(person, await photo(40, 40))).body.data
          const [stored] = await sql`select * from file where id = ${id}`
          expect(stored.user_id).toBe(SEEDED_ID)
          keys.push(stored.key)
          return id
        }
        await store()
        await person.json(`/api/v1/files/${await store()}`, { method: "DELETE" })
        await store()
        expect((await person.send("POST", "/api/auth/delete-user", {})).status).toBe(200)
        expect(await sql`select id from file where user_id = ${SEEDED_ID}`).toHaveLength(0)
        for (const key of keys) {
          const id = crypto.randomUUID()
          // WHY: the row comes back under the agent, so a read answers from the storage alone.
          await sql`insert into file (id, user_id, key, mime_types, preset) select ${id}, id, ${key}, '{image/avif,image/webp}', 'golden' from "user" where email = ${AGENT_EMAIL}`
          for (const type of ["image/avif", "image/webp"]) {
            expect((await read(id, type)).status).toBe(404)
          }
        }
      } finally {
        await sql`delete from file where preset = 'golden'`
        await sql.end()
        await removeSeededUser()
      }
    },
  )

  test.skipIf(!POSTGRES_URL)("a person cannot delete another person's file", async () => {
    await seedUser()
    const sql = await openDisposable()
    try {
      await sql`insert into file (id, user_id, key, mime_types, preset) values (${FILE_ID}, ${SEEDED_ID}, 'golden', '{image/webp}', 'user-avatar')`
      const { status } = await agent.json(`/api/v1/files/${FILE_ID}`, { method: "DELETE" })
      expect(status).toBe(404)
      expect(await sql`select id from file where id = ${FILE_ID}`).toHaveLength(1)
    } finally {
      await sql.end()
      await removeSeededUser()
    }
  })

  test("a deleted picture leaves the user and stops reading", async () => {
    const id = (await image())!.split("/").at(-1)!
    const { status } = await agent.json(`/api/v1/files/${id}`, { method: "DELETE" })
    expect(status).toBe(200)
    expect(await image()).toBeNull()
    expect((await read(id, "*/*")).status).toBe(404)
    expect((await agent.json(`/api/v1/files/${id}`, { method: "DELETE" })).status).toBe(404)
  })
})
