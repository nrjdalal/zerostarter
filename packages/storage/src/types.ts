export type StoredFile = {
  body: ReadableStream<Uint8Array>
  size: number
  type: string
}

export type Storage = {
  delete: (key: string) => Promise<void>
  get: (key: string) => Promise<StoredFile | null>
  put: (key: string, body: Uint8Array, type: string) => Promise<void>
  url: (key: string, options?: { expiresIn?: number }) => Promise<string>
}
