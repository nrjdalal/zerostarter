import { text, timestamp } from "drizzle-orm/pg-core"

export const baseColumns = {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}
