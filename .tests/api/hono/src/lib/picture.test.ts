import { expect, test } from "bun:test"
import { createRequire } from "node:module"

import { toPictures } from "../../../../../api/hono/src/lib/picture"
import { FILE_PRESETS } from "../../../../../packages/config/src/files"
import { fromRoot } from "../../../../root"

const sharp = createRequire(fromRoot("api/hono/package.json"))("sharp")
const rule = FILE_PRESETS["user-avatar"]

const draw = (width: number, height: number, background = "#c33") =>
  sharp({ create: { background, channels: 3, height, width } })
const sizes = async (bytes: Uint8Array) =>
  Promise.all(
    (await toPictures(bytes, rule)).map(async (picture) => {
      const { exif, height, width } = await sharp(picture.bytes).metadata()
      return { exif, height, type: picture.type, width }
    }),
  )

test.each(["avif", "jpeg", "png", "webp"])(
  "a turned %s photo becomes a square AVIF and WebP with no metadata",
  async (kind) => {
    const bytes = await draw(800, 600).withMetadata({ orientation: 6 }).toFormat(kind).toBuffer()
    expect(await sizes(bytes)).toEqual([
      { exif: undefined, height: 256, type: "image/avif", width: 256 },
      { exif: undefined, height: 256, type: "image/webp", width: 256 },
    ])
  },
)

test("a photo is turned the way its camera says", async () => {
  // WHY: red over blue, stored on its side, so an unturned copy would be red beside blue.
  const blue = await draw(300, 300, "#00f").png().toBuffer()
  const side = await draw(600, 300, "#f00")
    .composite([{ input: blue, left: 300, top: 0 }])
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer()
  const [, webp] = await toPictures(side, rule)
  const { data, info } = await sharp(webp!.bytes).raw().toBuffer({ resolveWithObject: true })
  const pixel = (x: number, y: number) => data[(y * info.width + x) * info.channels]!
  expect(pixel(20, 20)).toBeGreaterThan(200)
  expect(pixel(230, 20)).toBeGreaterThan(200)
  expect(pixel(20, 230)).toBeLessThan(50)
})

test("a small picture is not made bigger", async () => {
  expect((await sizes(await draw(40, 40).png().toBuffer()))[0]).toMatchObject({
    height: 40,
    width: 40,
  })
})

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
test.each([
  ["an SVG", () => Buffer.from(svg)],
  ["a GIF", () => draw(9, 9).gif().toBuffer()],
  ["a TIFF", () => draw(9, 9).tiff().toBuffer()],
  ["text", () => Buffer.from("hello")],
  ["an empty file", () => Buffer.alloc(0)],
  ["a cut JPEG", async () => (await draw(800, 600).jpeg().toBuffer()).subarray(0, 700)],
  ["a picture over 50 megapixels", () => draw(8000, 8000).png().toBuffer()],
])("%s is refused", async (_, bytes) => {
  await expect(toPictures(await bytes(), rule)).rejects.toThrow()
})
