// WHY: the API crops and stores the picture; this only makes a large photo small enough to send at once, still covering the size the API stores.
export const shrinkPicture = async (
  file: File,
  { height, width }: { height: number; width: number },
) => {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, Math.max(height / bitmap.height, width / bitmap.width))
  const canvas = new OffscreenCanvas(
    Math.ceil(bitmap.width * scale),
    Math.ceil(bitmap.height * scale),
  )
  const context = canvas.getContext("2d")!
  context.imageSmoothingQuality = "high"
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  // WHY: a browser that cannot write WebP writes a PNG here, which the API takes too.
  return new File([await canvas.convertToBlob({ type: "image/webp" })], "picture")
}
