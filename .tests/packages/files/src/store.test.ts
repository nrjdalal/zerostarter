import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { FILE_PRESETS, FILE_TYPES } from "../../../../packages/config/src/files"
import type { FileMimeType } from "../../../../packages/config/src/files"
import { Files } from "../../../../packages/files/node_modules/files-sdk"
import { fs } from "../../../../packages/files/node_modules/files-sdk/dist/fs"
// WHY: the package's own sharp, so the test and the code load one native library
import sharp from "../../../../packages/files/node_modules/sharp"
import {
  finishFileUpload,
  newUserFile,
  pruneUserFiles,
  removeUserFiles,
  runAfterResponse,
  variantKey,
} from "../../../../packages/files/src/store"
import type { UserFile, UserFileRecords } from "../../../../packages/files/src/store"

const rows = new Map<string, UserFile & { mimeTypes: FileMimeType[] }>()
const records: UserFileRecords = {
  add: async (row) => void rows.set(row.key, row),
  list: async (userId, preset) =>
    [...rows.values()].filter((row) => row.userId === userId && (!preset || row.preset === preset)),
  remove: async (keys) => keys.forEach((key) => rows.delete(key)),
}

const dirs: string[] = []
let store: Files
beforeEach(async () => {
  rows.clear()
  dirs.push(await mkdtemp(join(tmpdir(), "file-store-")))
  store = new Files({ adapter: fs({ root: dirs.at(-1)! }) })
})
afterAll(() => Promise.all(dirs.map((dir) => rm(dir, { force: true, recursive: true }))))

const keys = async () => (await store.list()).items.map((item) => item.key).toSorted()
const MIME_TYPES: FileMimeType[] = ["image/avif", "image/webp"]
const objects = (...files: UserFile[]) =>
  files.flatMap((file) => MIME_TYPES.map((type) => variantKey(file.key, type))).toSorted()
const at = (userId: string, time: number) =>
  newUserFile(userId, "user-avatar", 1767225600000 + time)
const put = async (file: UserFile) => {
  for (const type of MIME_TYPES)
    await store.upload(variantKey(file.key, type), "x", { contentType: type })
  rows.set(file.key, { ...file, mimeTypes: MIME_TYPES })
}

describe("FILE_PRESETS", () => {
  test.each(Object.entries(FILE_PRESETS))(
    "takes the mimeTypes, size and transform of %s from FILE_TYPES",
    (_, preset) => {
      const { accept, maxSize, transform } = preset
      expect(Object.values(FILE_TYPES)).toContainEqual({ accept, maxSize, transform })
    },
  )
})

describe("newUserFile", () => {
  test("names the key by time, preset and a random id that says neither", () => {
    const file = at("a", 1)
    expect(file.key).toBe(`user/a/v1767225600001-user-avatar-${file.id}`)
    expect(file.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/)
  })

  test("two uploads of one millisecond never share a key", () => {
    const made = Array.from({ length: 100 }, () => at("a", 1).key)
    expect(new Set(made).size).toBe(made.length)
  })
})

describe("cleanup", () => {
  test("keeps the newest of a preset with maxFiles 1, rows and files", async () => {
    const [older, current, newest, other] = [at("a", 1), at("a", 2), at("a", 3), at("b", 1)]
    for (const file of [older, current, newest, other]) await put(file)
    const replaced: unknown[] = []
    await pruneUserFiles(store, records, current, async (...args) => void replaced.push(args))
    expect(await keys()).toEqual(objects(newest, other))
    expect([...rows.keys()].toSorted()).toEqual([newest.key, other.key].toSorted())
    const pass = [[current.id, older.id], newest.id]
    expect(replaced).toEqual([pass, pass])
  })

  test("removes everything of one user", async () => {
    const other = at("ab", 1)
    await put(at("a", 1))
    await put(other)
    await removeUserFiles(store, records, "a")
    expect(await keys()).toEqual(objects(other))
    expect([...rows.keys()]).toEqual([other.key])
  })

  test("a row stays while its file cannot be deleted", async () => {
    const file = at("a", 1)
    await put(file)
    const logged = spyOn(console, "error").mockImplementation(() => {})
    const spy = spyOn(store, "delete").mockRejectedValue(new Error("down"))
    await removeUserFiles(store, records, "a")
    spy.mockRestore()
    logged.mockRestore()
    expect([...rows.keys()]).toEqual([file.key])
  })
})

describe("finishFileUpload", () => {
  const png = () =>
    sharp({ create: { background: "#c00", channels: 3, height: 300, width: 600 } })
      .png()
      .toBuffer()
  const run = async (file: UserFile, bytes?: Uint8Array) =>
    finishFileUpload({ bytes: bytes ?? (await png()), file, records, store })

  test("stores every type with one row, and removes the older one", async () => {
    await put(at("a", 1))
    const file = at("a", 2)
    await run(file)
    for (const [type, expected] of [
      ["image/avif", { compression: "av1", format: "heif" }],
      ["image/webp", { format: "webp" }],
    ] as const) {
      const stored = await store.download(variantKey(file.key, type))
      const metadata = await sharp(new Uint8Array(await stored.arrayBuffer())).metadata()
      expect(metadata).toMatchObject({ ...expected, height: 256, width: 256 })
    }
    expect(await keys()).toEqual(objects(file))
    expect(rows.get(file.key)).toMatchObject({ mimeTypes: MIME_TYPES })
    expect(rows.size).toBe(1)
  })

  test("gives a file it cannot read no row, and keeps the current one", async () => {
    const current = at("a", 1)
    await put(current)
    await run(at("a", 2), new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]))
    expect(await keys()).toEqual(objects(current))
    expect([...rows.keys()]).toEqual([current.key])
  })

  test("an older upload that finishes late removes its own file alone", async () => {
    const newer = at("a", 3)
    await put(newer)
    await run(at("a", 2))
    expect(await keys()).toEqual(objects(newer))
    expect([...rows.keys()]).toEqual([newer.key])
  })

  test("gives an SVG no row, though sharp could render it", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
    await run(at("a", 1), new TextEncoder().encode(svg))
    expect(await keys()).toEqual([])
    expect(rows.size).toBe(0)
  })

  test("removes its file when the row cannot be written", async () => {
    const spy = spyOn(records, "add").mockRejectedValue(new Error("database down"))
    await expect(run(at("a", 1))).rejects.toThrow("database down")
    spy.mockRestore()
    expect(await keys()).toEqual([])
  })
})

describe("runAfterResponse", () => {
  const context = Symbol.for("@vercel/request-context")
  const global = globalThis as unknown as Record<symbol, unknown>
  afterAll(() => void delete global[context])

  test("hands the work to Vercel's waitUntil", () => {
    const held: Promise<unknown>[] = []
    global[context] = {
      get: () => ({ waitUntil: (work: Promise<unknown>) => void held.push(work) }),
    }
    const work = runAfterResponse(Promise.resolve(), "label")
    expect(held).toEqual([work])
    delete global[context]
  })

  test("runs the work to its end elsewhere, and logs what it throws", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {})
    await runAfterResponse(Promise.reject(new Error("x")), "label")
    expect(logged).toHaveBeenCalledWith("label", new Error("x"))
    logged.mockRestore()
  })
})
