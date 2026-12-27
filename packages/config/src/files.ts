export type FileMimeType = "image/avif" | "image/jpeg" | "image/png" | "image/webp"

type FilePresetRule = {
  // WHY: named as the browser names them: accept as in <input accept>, maxSize as File.size counts.
  accept: FileMimeType[]
  height: number
  maxSize: number
  // WHY: a file is stored once as each of these, and a read answers with the one its Accept header prefers.
  mimeTypes: FileMimeType[]
  width: number
}

// WHY: the API and the web both read these. Vercel refuses a request body over 4.5 MB, so a maxSize stays under it.
export const FILE_PRESETS = {
  "user-avatar": {
    accept: ["image/avif", "image/jpeg", "image/png", "image/webp"],
    height: 256,
    maxSize: 4 * 1024 * 1024,
    mimeTypes: ["image/avif", "image/webp"],
    width: 256,
  },
} satisfies Record<string, FilePresetRule>

export type FilePreset = keyof typeof FILE_PRESETS
