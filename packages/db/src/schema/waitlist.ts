import { pgTable, text, timestamp } from "drizzle-orm/pg-core"

export const waitlist = pgTable("waitlist", {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  email: text("email").notNull().unique(),
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
})
