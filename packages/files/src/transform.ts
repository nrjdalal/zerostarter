import type { FileMimeType, FileTransform } from "@packages/config/files"
import sharp from "sharp"

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end))

// WHY: the client's content type is a claim, so the first bytes decide, and SVG, which can script, is none of these
export const fileTypeOf = (bytes: Uint8Array): FileMimeType | null => {
  if (ascii(bytes, 4, 12) === "ftypavif") return "image/avif"
  if (ascii(bytes, 0, 4) === "GIF8") return "image/gif"
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg"
  if (ascii(bytes, 0, 4) === "\x89PNG") return "image/png"
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp"
  return null
}

export const hasFileType = (bytes: Uint8Array, mimeTypes: FileMimeType[]) => {
  const found = fileTypeOf(bytes)
  return found !== null && mimeTypes.includes(found)
}

// WHY: the orientation applied, all metadata dropped and nothing enlarged, or null for a file sharp cannot read; the caller checks the type first, since sharp would render an SVG
export const applyTransform = async (
  bytes: Uint8Array,
  { fit, height, quality, width }: FileTransform,
  type: FileMimeType,
): Promise<Uint8Array | null> => {
  try {
    const source = sharp(bytes, { failOn: "warning", limitInputPixels: 50_000_000 })
    // WHY: a cover crop shrinks its target to fit a smaller source, so it keeps its shape without enlarging
    const { autoOrient } = await source.metadata()
    const scale =
      height && fit === "cover"
        ? Math.min(1, autoOrient.width / width, autoOrient.height / height)
        : 1
    return await source
      .rotate()
      .resize({
        fit: height ? fit : undefined,
        height: height && Math.round(height * scale),
        width: Math.round(width * scale),
        withoutEnlargement: true,
      })
      .toFormat(type.slice("image/".length) as "avif" | "gif" | "jpeg" | "png" | "webp", {
        quality: Math.round(quality * 100),
      })
      .toBuffer()
  } catch {
    return null
  }
}
