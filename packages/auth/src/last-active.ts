import { db, user } from "@packages/db"
import { eq, sql } from "drizzle-orm"

// WHY: the users list sorts on user.last_active_at instead of grouping sessions on every load, so every session write stamps it with the session's own time; a sign-out or a ban deletes sessions and keeps the stamp.
// WHY: best effort, as the allowlist grant is: this sits on the sign-in path, and the next session write repairs a missed stamp.
export const recordLastActive = async (session: {
  impersonatedBy?: string | null
  updatedAt: Date
  userId: string
}) => {
  // WHY: an admin acting as someone is not that person being active.
  if (session.impersonatedBy) return
  try {
    await db
      .update(user)
      // WHY: updated_at set to itself, since $onUpdate would otherwise stamp it and a session write is not a change to the account.
      .set({ lastActiveAt: session.updatedAt, updatedAt: sql`${user.updatedAt}` })
      .where(eq(user.id, session.userId))
  } catch (error) {
    console.error("last active stamp failed:", error)
  }
}
