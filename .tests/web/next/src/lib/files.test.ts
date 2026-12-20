import { expect, test } from "bun:test"

import { FILE_TYPES, fileInputProps } from "../../../../../packages/config/src/files"
import type { ComponentProps } from "../../../../../web/next/node_modules/@types/react"
import { drawArea, fileHint, fileSchema, waitForFile } from "../../../../../web/next/src/lib/files"

test("a preset's input props spread onto an <input>", () => {
  // WHY: the annotation fails check-types if these stop spreading onto an <input> with no cast
  const props: ComponentProps<"input"> = fileInputProps("user-avatar")
  expect(props.type).toBe("file")
})

test("a file the preset refuses is named before the upload", () => {
  const schema = fileSchema("user-avatar")
  const file = (size: number, type: string) => new File([new Uint8Array(size)], "a", { type })
  const message = (size: number, type: string) =>
    schema.safeParse(file(size, type)).error?.issues[0]?.message
  expect(schema.safeParse(file(10, "image/png")).success).toBeTrue()
  expect(message(10, "image/gif")).toBe("This file type is not accepted")
  expect(message(4 * 1024 * 1024 + 1, "image/png")).toBe("The file is larger than 4 MB")
})

test("the hint reads the preset's types and size", () => {
  expect(fileHint("user-avatar")).toBe("AVIF, JPEG, PNG, WEBP, up to 4 MB.")
})

test("a cover crop takes the middle square and never enlarges", () => {
  const { transform } = FILE_TYPES.avatar
  expect(drawArea({ height: 400, width: 600 }, transform)).toEqual({
    crop: { height: 400, width: 400 },
    height: 256,
    width: 256,
    x: 100,
    y: 0,
  })
  expect(drawArea({ height: 50, width: 100 }, transform)).toEqual({
    crop: { height: 50, width: 50 },
    height: 50,
    width: 50,
    x: 25,
    y: 0,
  })
})

test("a width alone keeps the aspect ratio", () => {
  const { transform } = FILE_TYPES.image
  expect(drawArea({ height: 2000, width: 3840 }, transform)).toMatchObject({
    height: 1000,
    width: 1920,
  })
  expect(drawArea({ height: 10, width: 20 }, transform)).toMatchObject({ height: 10, width: 20 })
})

test("waiting backs off to 4 s and gives up after about a minute", async () => {
  const delays: number[] = []
  const sleep = async (ms: number) => void delays.push(ms)
  const head = async () => new Response(null, { status: 404 })
  expect(await waitForFile("http://api/file", { head, sleep })).toBe(false)
  expect(delays.slice(0, 5)).toEqual([500, 1000, 2000, 4000, 4000])
  expect(delays.reduce((sum, ms) => sum + ms, 0)).toBeLessThan(65_000)
})

test("waiting ends on the first 200, a failed request included", async () => {
  let calls = 0
  const head = async () => {
    calls += 1
    if (calls === 1) throw new TypeError("offline")
    return new Response(null, { status: calls < 3 ? 404 : 200 })
  }
  expect(await waitForFile("http://api/file", { head, sleep: async () => {} })).toBe(true)
  expect(calls).toBe(3)
})
