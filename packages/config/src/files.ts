// WHY: each maxSize below fits under Vercel's 4.5 MB request body cap with the multipart framing
const MB = 1024 * 1024

// WHY: the types an upload may be in or be written as
export type FileMimeType = "image/avif" | "image/gif" | "image/jpeg" | "image/png" | "image/webp"

export type FileTransform = {
  // WHY: used only where both width and height are set
  fit?: "contain" | "cover" | "fill"
  // WHY: none keeps the aspect ratio
  height?: number
  // WHY: every upload is written once per type, and a read takes the first one its Accept lists, else the last
  mimeTypes: FileMimeType[]
  // WHY: the browser's 0 to 1 scale, as canvas toBlob takes it
  quality: number
  width: number
}

type FileTypeRule = { accept: FileMimeType[]; maxSize: number; transform: FileTransform }

// WHY: named as the browser names them, accept as in <input accept>, maxSize as against File.size and mimeTypes and quality as canvas toBlob takes them, so the api and the web read one config, with no SVG, which can script
export const FILE_TYPES = {
  avatar: {
    accept: ["image/avif", "image/jpeg", "image/png", "image/webp"],
    maxSize: 4 * MB,
    transform: {
      fit: "cover",
      height: 256,
      mimeTypes: ["image/avif", "image/webp"],
      quality: 0.8,
      width: 256,
    },
  },
  image: {
    accept: ["image/avif", "image/gif", "image/jpeg", "image/png", "image/webp"],
    maxSize: 4 * MB,
    transform: { mimeTypes: ["image/avif", "image/webp"], quality: 0.8, width: 1920 },
  },
} satisfies Record<string, FileTypeRule>

export type FilePresetRule = FileTypeRule & {
  // WHY: the most of a user's files that stay, newest first, where none means no limit
  maxFiles?: number
  // WHY: uploads per user in one window, counted apart for each preset
  rateLimit: { limit: number; windowMs: number }
  // WHY: anyone reads a public preset's file by its id, and only its owner a private one
  visibility: "private" | "public"
}

// WHY: a preset is named <owner>-<thing>, such as user-avatar, and decides what a file uploaded under it may be and become
export const FILE_PRESETS = {
  "user-avatar": {
    ...FILE_TYPES.avatar,
    maxFiles: 1,
    rateLimit: { limit: 10, windowMs: 10 * 60 * 1000 },
    visibility: "public",
  },
} satisfies Record<string, FilePresetRule>

export type FilePreset = keyof typeof FILE_PRESETS

// WHY: a file input's own attributes for a preset, so a page never states a type or a count the api would refuse
export const fileInputProps = (
  preset: FilePreset,
): { accept: string; multiple: boolean; type: "file" } => {
  const { accept, maxFiles }: FilePresetRule = FILE_PRESETS[preset]
  return { accept: accept.join(","), multiple: (maxFiles ?? Infinity) > 1, type: "file" }
}
