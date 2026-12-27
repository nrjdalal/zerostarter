import type { FileMimeType } from "@packages/config/files"
import sharp from "sharp"

// WHY: the file's bytes decide what it is, never its name or stated type: sharp opens these four kinds and refuses all others, SVG among them.
sharp.block({ operation: ["VipsForeignLoad"] })
sharp.unblock({
  operation: ["Heif", "Jpeg", "Png", "Webp"].map((kind) => `VipsForeignLoad${kind}Buffer`),
})

const FORMATS = {
  "image/avif": "avif",
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
} as const satisfies Record<FileMimeType, string>

type Rule = { height: number; mimeTypes: FileMimeType[]; width: number }

export const toPictures = async (bytes: Uint8Array, { height, mimeTypes, width }: Rule) => {
  // WHY: a small file can open into a huge picture, so 50 megapixels is the most it may hold.
  const picture = sharp(bytes, { limitInputPixels: 50_000_000 })
    .autoOrient()
    .resize(width, height, { withoutEnlargement: true })
  return Promise.all(
    mimeTypes.map(async (type) => ({
      bytes: await picture
        .clone()
        // WHY: sharp's own quality for each kind, and effort 2 makes an AVIF in about a tenth of the time at the same size.
        .toFormat(FORMATS[type], type === "image/avif" ? { effort: 2 } : {})
        .toBuffer(),
      type,
    })),
  )
}
