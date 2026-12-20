import { db, file } from "@packages/db"
import { and, eq, inArray } from "drizzle-orm"

import type { UserFileRecords } from "@/store"

const columns = { id: file.id, key: file.key, mimeTypes: file.mimeTypes }

export const userFileRecords: UserFileRecords = {
  add: async (record) => void (await db.insert(file).values(record)),
  list: (userId, preset) =>
    db
      .select(columns)
      .from(file)
      .where(and(eq(file.userId, userId), preset ? eq(file.preset, preset) : undefined)),
  remove: async (keys) => {
    if (keys.length > 0) await db.delete(file).where(inArray(file.key, keys))
  },
}

export const findUserFile = async (id: string) => {
  const [row] = await db
    .select({ ...columns, userId: file.userId, preset: file.preset })
    .from(file)
    .where(eq(file.id, id))
  return row ?? null
}
