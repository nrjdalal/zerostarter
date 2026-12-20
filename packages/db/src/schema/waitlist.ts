import { pgTable, text } from "drizzle-orm/pg-core"

import { baseColumns } from "@/columns"

export const waitlist = pgTable("waitlist", {
  ...baseColumns,
  email: text("email").notNull().unique(),
})
