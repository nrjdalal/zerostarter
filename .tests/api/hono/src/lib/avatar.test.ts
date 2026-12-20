import { describe, expect, test } from "bun:test"

// WHY: the api's own sharp, so the test and the code load one native library
import sharp from "../../../../../api/hono/node_modules/sharp"
import { toAvatar } from "../../../../../api/hono/src/lib/avatar"

const image = (width = 64, height = 32) =>
  sharp({ create: { background: "#c00", channels: 3, height, width } })

const shape = async (bytes: Uint8Array | null) => {
  const { format, height, width } = await sharp(bytes!).metadata()
  return { format, height, width }
}

describe("toAvatar", () => {
  test.each(["avif", "gif", "jpeg", "png", "webp"] as const)(
    "turns a %s into a 256px square WebP",
    async (format) => {
      const input = await image().toFormat(format).toBuffer()
      expect(await shape(await toAvatar(input))).toEqual({
        format: "webp",
        height: 256,
        width: 256,
      })
    },
  )

  test("applies the orientation, then drops all metadata", async () => {
    const input = await image()
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: "N" } })
      .withMetadata({ orientation: 6 })
      .toBuffer()
    expect((await sharp(input).metadata()).exif).toBeDefined()
    const output = await sharp((await toAvatar(input))!).metadata()
    expect(output.exif).toBeUndefined()
    expect(output.orientation).toBeUndefined()
  })

  test.each([
    ["an SVG", '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'],
    ["an HTML page", "<!doctype html><script>alert(1)</script>"],
    ["a PDF", "%PDF-1.7\n%âãÏÓ"],
    ["nothing", ""],
  ])("refuses %s, whatever it is named", async (_, content) => {
    expect(await toAvatar(new TextEncoder().encode(content))).toBeNull()
  })

  test("refuses a file cut short after a real header", async () => {
    const input = await image(512, 512).png().toBuffer()
    expect(await toAvatar(input.subarray(0, 60))).toBeNull()
  })

  test("refuses an image that claims more than 50 megapixels", async () => {
    const input = await image(8000, 8000).png().toBuffer()
    expect(await toAvatar(input)).toBeNull()
  })
})
