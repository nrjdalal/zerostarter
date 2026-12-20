import { describe, expect, test } from "bun:test"

import { FILE_TYPES } from "../../../../packages/config/src/files"
// WHY: the package's own sharp, so the test and the code load one native library
import sharp from "../../../../packages/files/node_modules/sharp"
import { applyTransform, fileTypeOf, hasFileType } from "../../../../packages/files/src/transform"

const { avatar, image } = FILE_TYPES

const picture = (width: number, height: number) =>
  sharp({ create: { background: "#c00", channels: 3, height, width } })

const shape = async (bytes: Uint8Array | null) => {
  const { format, height, width } = await sharp(bytes!).metadata()
  return { format, height, width }
}

describe("applyTransform", () => {
  test.each(["avif", "gif", "jpeg", "png", "webp"] as const)(
    "turns a %s into a 256px square WebP",
    async (format) => {
      const input = await picture(600, 300).toFormat(format).toBuffer()
      expect(await shape(await applyTransform(input, avatar.transform, "image/webp"))).toEqual({
        format: "webp",
        height: 256,
        width: 256,
      })
    },
  )

  test("narrows a wide image to 1920 and scales its height", async () => {
    const input = await picture(3000, 1500).png().toBuffer()
    expect(await shape(await applyTransform(input, image.transform, "image/webp"))).toEqual({
      format: "webp",
      height: 960,
      width: 1920,
    })
  })

  test("never enlarges a small image", async () => {
    const input = await picture(100, 50).png().toBuffer()
    expect(await shape(await applyTransform(input, image.transform, "image/webp"))).toEqual({
      format: "webp",
      height: 50,
      width: 100,
    })
  })

  test.each([
    [100, 50, 50],
    [50, 100, 50],
    [300, 200, 200],
    [600, 300, 256],
  ])(
    "crops a %dx%d source to a %dpx square avatar, never enlarging",
    async (width, height, side) => {
      const input = await picture(width, height).png().toBuffer()
      expect(await shape(await applyTransform(input, avatar.transform, "image/webp"))).toEqual({
        format: "webp",
        height: side,
        width: side,
      })
    },
  )

  test("crops by the oriented size", async () => {
    const input = await picture(300, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    const output = await applyTransform(
      input,
      { ...avatar.transform, height: 300, width: 100 },
      "image/webp",
    )
    expect(await shape(output)).toEqual({ format: "webp", height: 300, width: 100 })
  })

  test("writes AVIF where asked for it", async () => {
    const input = await picture(64, 64).png().toBuffer()
    const output = await applyTransform(input, image.transform, "image/avif")
    expect(await sharp(output!).metadata()).toMatchObject({ compression: "av1", format: "heif" })
  })

  test("applies the orientation, then drops all metadata", async () => {
    const input = await picture(600, 300)
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: "N" } })
      .withMetadata({ orientation: 6 })
      .toBuffer()
    expect((await sharp(input).metadata()).exif).toBeDefined()
    const output = await sharp(
      (await applyTransform(input, image.transform, "image/webp"))!,
    ).metadata()
    expect(output.exif).toBeUndefined()
    expect(output.orientation).toBeUndefined()
    expect({ height: output.height, width: output.width }).toEqual({ height: 600, width: 300 })
  })

  test.each([
    ["an HTML page", "<!doctype html><script>alert(1)</script>"],
    ["a PDF", "%PDF-1.7\n"],
    ["nothing", ""],
  ])("reads no image from %s", async (_, content) => {
    expect(
      await applyTransform(new TextEncoder().encode(content), image.transform, "image/webp"),
    ).toBeNull()
  })
})

const bytesOf = (text: string) => new TextEncoder().encode(text)

describe("fileTypeOf", () => {
  test.each(FILE_TYPES.image.accept)(
    "reads %s from a file sharp wrote and can decode",
    async (type) => {
      const format = type.split("/")[1] as "avif" | "gif" | "jpeg" | "png" | "webp"
      const bytes = await sharp({
        create: { background: "#c00", channels: 3, height: 8, width: 8 },
      })
        .toFormat(format)
        .toBuffer()
      expect(fileTypeOf(bytes)).toBe(type)
      expect(hasFileType(bytes, FILE_TYPES.image.accept)).toBeTrue()
      expect((await sharp(bytes).raw().toBuffer()).length).toBeGreaterThan(0)
    },
  )

  test("takes a GIF as an image, and not as an avatar", async () => {
    const gif = await sharp({ create: { background: "#c00", channels: 3, height: 8, width: 8 } })
      .gif()
      .toBuffer()
    expect(hasFileType(gif, FILE_TYPES.image.accept)).toBeTrue()
    expect(hasFileType(gif, FILE_TYPES.avatar.accept)).toBeFalse()
  })

  test.each([
    ["an SVG", '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'],
    ["an SVG with a prolog", '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>'],
    ["nothing", ""],
  ])("refuses %s", (_, content) => {
    expect(hasFileType(bytesOf(content), FILE_TYPES.image.accept)).toBeFalse()
  })
})
