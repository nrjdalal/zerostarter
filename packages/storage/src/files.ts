import { Files, FilesError } from "files-sdk"
import type { Adapter } from "files-sdk"

import { assertKey } from "@/key"
import type { Storage } from "@/types"

// WHY: files-sdk calls any 404 NotFound, a missing bucket included, so the store's own code decides
const MISSING_OBJECT = new Set(["ENOENT", "NoSuchKey"])

const isMissingObject = (error: unknown) =>
  error instanceof FilesError && MISSING_OBJECT.has((error.cause as { code?: string })?.code ?? "")

export const fromAdapter = (adapter: Adapter): Storage => {
  const files = new Files({ adapter })

  return {
    delete: async (key) => {
      await files.delete(assertKey(key))
    },
    get: async (key) => {
      try {
        const file = await files.download(assertKey(key))
        return { body: file.stream(), size: file.size, type: file.type }
      } catch (error) {
        if (isMissingObject(error)) return null
        throw error
      }
    },
    put: async (key, body, type) => {
      await files.upload(assertKey(key), body, { contentType: type })
    },
    url: async (key, options) => files.url(assertKey(key), options),
  }
}
