import { FILE_PRESETS } from "@packages/config/files"
import type { FileMimeType, FilePreset, FilePresetRule } from "@packages/config/files"
import { waitUntil } from "@vercel/functions"
import type { Files } from "files-sdk"

import { applyTransform, hasFileType } from "@/transform"

export type UserFile = {
  id: string
  userId: string
  key: string
  preset: FilePreset
}

// WHY: the key carries no extension, and each of the mimeTypes is one object under it
type StoredUserFile = { id: string; key: string; mimeTypes: FileMimeType[] }

export const variantKey = (key: string, type: string) => `${key}.${type.split("/")[1]}`

// WHY: a row per stored file, so a public id finds its key and a sweep takes no storage list call
export type UserFileRecords = {
  add: (record: UserFile & { mimeTypes: FileMimeType[] }) => Promise<void>
  list: (userId: string, preset?: FilePreset) => Promise<StoredUserFile[]>
  remove: (keys: string[]) => Promise<void>
}

// WHY: keys of one user and preset sort by time, and the random id keeps two of one millisecond apart
export const newUserFile = (userId: string, preset: FilePreset, time = Date.now()): UserFile => {
  const id = crypto.randomUUID()
  return { id, userId, key: `user/${userId}/v${time}-${preset}-${id}`, preset }
}

// WHY: a failed delete leaves a stray file, which must not turn the caller's own outcome into another
const deleteStoredFile = (store: Files, key: string) =>
  store.delete(key).catch((error) => console.error("file delete failed:", key, error))

// WHY: throws on a failed delete, so the row stays for a later try
export const deleteUserFile = async (
  store: Files,
  records: UserFileRecords,
  { key, mimeTypes }: Pick<StoredUserFile, "key" | "mimeTypes">,
) => {
  await Promise.all(mimeTypes.map((type) => store.delete(variantKey(key, type))))
  await records.remove([key])
}

const removeRecordedFiles = async (
  store: Files,
  records: UserFileRecords,
  rows: StoredUserFile[],
) => {
  await Promise.all(
    rows.map((row) =>
      deleteUserFile(store, records, row).catch((error) =>
        console.error("file delete failed:", row.key, error),
      ),
    ),
  )
}

// WHY: every pass keeps the newest by key, so one that finishes late removes its own file, never a newer one
export const pruneUserFiles = async (
  store: Files,
  records: UserFileRecords,
  { userId, preset }: Pick<UserFile, "userId" | "preset">,
  replace?: (removed: string[], newest: string) => Promise<void>,
) => {
  const { maxFiles }: FilePresetRule = FILE_PRESETS[preset]
  if (!maxFiles) return
  const rows = (await records.list(userId, preset)).toSorted((a, b) => (a.key < b.key ? 1 : -1))
  const old = rows.slice(maxFiles)
  if (old.length === 0) return
  // WHY: before the files go, so nothing that pointed at one is left pointing at nothing
  await replace?.(
    old.map((row) => row.id),
    rows[0]!.id,
  )
  await removeRecordedFiles(store, records, old)
  // WHY: again, for an update-user that passed its row check before the rows went and wrote after the first pass
  await replace?.(
    old.map((row) => row.id),
    rows[0]!.id,
  )
}

// WHY: for the day a path deletes a user, called before the row goes, since the cascade drops the file rows; nothing calls it until then
export const removeUserFiles = async (store: Files, records: UserFileRecords, userId: string) => {
  await removeRecordedFiles(store, records, await records.list(userId))
}

// WHY: Vercel may stop a function at its response unless waitUntil holds it, and elsewhere the promise just runs on
export const runAfterResponse = (work: Promise<void>, label: string) => {
  const held = work.catch((error) => console.error(label, error))
  waitUntil(held)
  return held
}

// WHY: runs after the response, and only a processed file is ever stored or given a row
export const finishFileUpload = async (upload: {
  bytes: Uint8Array
  file: UserFile
  records: UserFileRecords
  replace?: (removed: string[], newest: string) => Promise<void>
  store: Files
}) => {
  const { bytes, file, records, replace, store } = upload
  const { accept, transform }: FilePresetRule = FILE_PRESETS[file.preset]
  // WHY: checked here too, since sharp would render an SVG
  if (!hasFileType(bytes, accept)) return
  const variants: { bytes: Uint8Array; type: FileMimeType }[] = []
  for (const type of transform.mimeTypes) {
    const transformed = await applyTransform(bytes, transform, type)
    if (!transformed) return
    variants.push({ bytes: transformed, type })
  }
  // WHY: every file before the row, so a readable id has all its mimeTypes and a sweep never drops a row still being written
  try {
    for (const variant of variants)
      await store.upload(variantKey(file.key, variant.type), variant.bytes, {
        contentType: variant.type,
      })
    await records.add({ ...file, mimeTypes: transform.mimeTypes })
  } catch (error) {
    await Promise.all(
      transform.mimeTypes.map((type) => deleteStoredFile(store, variantKey(file.key, type))),
    )
    throw error
  }
  await pruneUserFiles(store, records, file, replace)
}
