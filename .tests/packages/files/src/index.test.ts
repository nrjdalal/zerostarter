import { expect, spyOn, test } from "bun:test"

import { resolve } from "pathe"

import { createFiles, objectKey, removeStored } from "../../../../packages/files/src/index"
import { tmpDir } from "../../../tmp"

const BLANK = {
  FILES_DIR: undefined,
  NODE_ENV: "production",
  S3_ACCESS_KEY_ID: undefined,
  S3_BUCKET: undefined,
  S3_ENDPOINT: undefined,
  S3_REGION: "us-east-1",
  S3_SECRET_ACCESS_KEY: undefined,
} satisfies Parameters<typeof createFiles>[0]
const S3 = { S3_ACCESS_KEY_ID: "id", S3_BUCKET: "bucket", S3_SECRET_ACCESS_KEY: "secret" }

test("production has no storage until a folder or all three S3 keys are set, and the bucket wins", async () => {
  const FILES_DIR = tmpDir("files")
  expect(createFiles(BLANK)).toBeNull()
  for (const key of Object.keys(S3)) {
    expect(createFiles({ ...BLANK, ...S3, [key]: undefined })).toBeNull()
  }
  expect(createFiles({ ...BLANK, FILES_DIR })?.adapter).toMatchObject({
    name: "fs",
    root: FILES_DIR,
  })
  expect(createFiles({ ...BLANK, ...S3, FILES_DIR })?.adapter.name).toBe("s3-fetch")
  const r2 = createFiles({ ...BLANK, ...S3, S3_ENDPOINT: "https://r2.test" })
  expect(await r2?.url("a")).toStartWith("https://r2.test/bucket/a")
})

test("local dev keeps files in .uploads with nothing set", () => {
  expect(createFiles({ ...BLANK, NODE_ENV: "local" })?.adapter).toMatchObject({
    name: "fs",
    root: resolve("../../.uploads"),
  })
})

test("a folder gives back what it was given", async () => {
  const files = createFiles({ ...BLANK, FILES_DIR: tmpDir("files") })!
  await files.upload("user/a.webp", new Uint8Array([1, 2]), { contentType: "image/webp" })
  expect(await (await files.download("user/a.webp")).arrayBuffer()).toEqual(
    new Uint8Array([1, 2]).buffer,
  )
})

const ROW = { key: "user/a", mimeTypes: ["image/avif", "image/webp"] }

test("a stored file goes in all its types", async () => {
  const files = createFiles({ ...BLANK, FILES_DIR: tmpDir("files") })!
  for (const type of ROW.mimeTypes) await files.upload(objectKey(ROW.key, type), "a")
  expect((await files.list()).items.map((item) => item.key)).toEqual(["user/a.avif", "user/a.webp"])
  await removeStored([ROW], files)
  expect((await files.list()).items).toEqual([])
})

test("a storage that fails or is off stops nothing, and each failure writes one line", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {})
  try {
    await removeStored([ROW], null)
    expect(log).not.toHaveBeenCalled()
    const files = createFiles({ ...BLANK, ...S3, S3_ENDPOINT: "http://127.0.0.1:1" })
    await removeStored([ROW], files)
    spyOn(files!, "delete").mockRejectedValue(new Error("down"))
    await removeStored([ROW], files)
    const line = expect.stringMatching(
      /^\[files\] could not delete user\/a.avif, user\/a.webp: .+$/,
    )
    expect(log.mock.calls).toEqual([[line], [line]])
  } finally {
    log.mockRestore()
  }
})
