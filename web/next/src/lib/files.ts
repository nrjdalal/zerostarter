import { FILE_PRESETS } from "@packages/config/files"
import type { FilePreset, FilePresetRule, FileTransform } from "@packages/config/files"

import { z } from "@/lib/zod"

// WHY: the api refuses by the same two rules, so this only spares the upload
export const fileSchema = (preset: FilePreset) => {
  const { accept, maxSize }: FilePresetRule = FILE_PRESETS[preset]
  return z
    .file()
    .check(
      z.mime(accept, "This file type is not accepted"),
      z.maxSize(maxSize, `The file is larger than ${maxSize / 1024 / 1024} MB`),
    )
}

// WHY: the hint under an input, from the same rules, so it never drifts from them
export const fileHint = (preset: FilePreset) => {
  const { accept, maxSize }: FilePresetRule = FILE_PRESETS[preset]
  const types = accept.map((type) => type.split("/")[1]!.toUpperCase()).join(", ")
  return `${types}, up to ${maxSize / 1024 / 1024} MB.`
}

// WHY: the api's applyTransform in canvas terms, so the preview is the picture it will store
export const drawArea = (
  source: { height: number; width: number },
  { fit, height, width }: FileTransform,
) => {
  if (height && fit === "cover") {
    const scale = Math.min(1, source.width / width, source.height / height)
    const out = { height: Math.round(height * scale), width: Math.round(width * scale) }
    const zoom = Math.max(out.width / source.width, out.height / source.height)
    const crop = { height: out.height / zoom, width: out.width / zoom }
    return {
      ...out,
      crop,
      x: (source.width - crop.width) / 2,
      y: (source.height - crop.height) / 2,
    }
  }
  const scale = Math.min(1, width / source.width, height ? height / source.height : 1)
  return {
    crop: source,
    height: Math.round(source.height * scale),
    width: Math.round(source.width * scale),
    x: 0,
    y: 0,
  }
}

export const resizeImage = async (file: File, transform: FileTransform) => {
  // WHY: the browser's own decode message is no help to a reader
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This file could not be read as an image")
  })
  const { crop, height, width, x, y } = drawArea(bitmap, transform)
  const canvas = document.createElement("canvas")
  canvas.height = height
  canvas.width = width
  canvas.getContext("2d")!.drawImage(bitmap, x, y, crop.width, crop.height, 0, 0, width, height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/webp", transform.quality),
  )
  if (!blob) throw new Error("canvas could not encode the image")
  // WHY: a browser that cannot write WebP writes PNG, so the name and type follow the blob
  return new File([blob], `upload.${blob.type.split("/")[1]}`, { type: blob.type })
}

// WHY: the file is readable only once the api has processed it, and one it cannot process never is
export const waitForFile = async (
  url: string,
  {
    head = (target: string) => fetch(target, { cache: "no-store", method: "HEAD" }),
    sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
  } = {},
) => {
  for (let delay = 500, waited = 0; waited < 60_000; delay = Math.min(delay * 2, 4000)) {
    await sleep(delay)
    waited += delay
    const response = await head(url).catch(() => null)
    if (response?.ok) return true
  }
  return false
}
