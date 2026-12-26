import { expect, test } from "bun:test"

process.env.SKIP_ENV_VALIDATION = "true"
const { createFiles } = await import("../../../../packages/files/src/index")
const { tmpDir } = await import("../../../tmp")

const S3 = { S3_ACCESS_KEY_ID: "id", S3_BUCKET: "bucket", S3_SECRET_ACCESS_KEY: "secret" }
const env = (keys: object) =>
  createFiles({ NODE_ENV: "production", S3_REGION: "us-east-1", ...keys } as Parameters<
    typeof createFiles
  >[0])

test("production has no storage until a folder or all three S3 keys are set", () => {
  expect(env({})).toBeNull()
  for (const key of Object.keys(S3)) expect(env({ ...S3, [key]: undefined })).toBeNull()
  expect(env({ FILES_DIR: tmpDir("files") })).not.toBeNull()
  expect(env(S3)).not.toBeNull()
})

test("local dev keeps files in a folder with nothing set", () => {
  expect(env({ NODE_ENV: "local" })).not.toBeNull()
})

test("a folder gives back what it was given", async () => {
  const files = env({ FILES_DIR: tmpDir("files") })!
  await files.upload("user/a.webp", new Uint8Array([1, 2]), { contentType: "image/webp" })
  expect(await (await files.download("user/a.webp")).arrayBuffer()).toEqual(
    new Uint8Array([1, 2]).buffer,
  )
})
