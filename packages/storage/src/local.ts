import { join } from "pathe"

import { assertKey } from "@/key"
import type { Storage } from "@/types"

export const createLocalStorage = ({ baseUrl, dir }: { baseUrl: string; dir: string }): Storage => {
  const fileFor = (key: string) => Bun.file(join(dir, assertKey(key)))

  return {
    delete: async (key) => {
      const file = fileFor(key)
      if (await file.exists()) await file.delete()
    },
    get: async (key) => {
      const file = fileFor(key)
      if (!(await file.exists())) return null
      return { body: file.stream(), size: file.size, type: file.type }
    },
    // WHY: no sidecar file, so `get` reads the type from the key's extension
    put: async (key, body) => {
      await Bun.write(fileFor(key), body)
    },
    url: async (key) => `${baseUrl}/${assertKey(key)}`,
  }
}
