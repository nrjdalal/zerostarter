import type { FileMimeType, FilePreset } from "@packages/config/files"
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core"

import { user } from "@/schema/auth"

export const file = pgTable(
  "file",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull().unique(),
    mimeTypes: text("mime_types").array().$type<FileMimeType[]>().notNull(),
    preset: text("preset").$type<FilePreset>().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("file_userId_preset_idx").on(table.userId, table.preset)],
)
