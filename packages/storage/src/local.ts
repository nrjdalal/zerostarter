import { fs } from "files-sdk/fs"

import { fromAdapter } from "@/files"
import type { Storage } from "@/types"

export const createLocalStorage = ({ baseUrl, dir }: { baseUrl: string; dir: string }): Storage => {
  const storage = fromAdapter(fs({ root: dir, urlBaseUrl: baseUrl }))
  // WHY: a link to the local disk cannot expire, and the fs adapter refuses to sign one that does
  return { ...storage, url: (key) => storage.url(key) }
}
