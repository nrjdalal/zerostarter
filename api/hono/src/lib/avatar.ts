import sharp from "sharp"

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end))

// WHY: the client's content type is a claim, so the first bytes decide, and SVG, which can script, has none here
const isRaster = (bytes: Uint8Array) =>
  (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
  ascii(bytes, 0, 4) === "\x89PNG" ||
  ascii(bytes, 0, 4) === "GIF8" ||
  (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") ||
  ascii(bytes, 4, 12) === "ftypavif"

// WHY: a 256px square WebP with the orientation applied and all metadata dropped, or null for anything that is not a sound raster image
export const toAvatar = async (bytes: Uint8Array): Promise<Uint8Array | null> => {
  if (!isRaster(bytes)) return null
  try {
    return await sharp(bytes, { failOn: "warning", limitInputPixels: 50_000_000 })
      .rotate()
      .resize(256, 256)
      .webp()
      .toBuffer()
  } catch {
    return null
  }
}
