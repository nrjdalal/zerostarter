import { db, logError, user } from "@packages/db"
import { and, eq, isNull, lt, or, sql } from "drizzle-orm"

// WHY: the users list sorts on user.last_active_at instead of grouping sessions on every load, so every session write moves it forward to the session's own time; a sign-out or a ban deletes sessions and keeps the stamp.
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
      // WHY: two session writes' hooks can finish out of order, so a stamp only moves forward, as the max over sessions it replaced did.
      .where(
        and(
          eq(user.id, session.userId),
          or(isNull(user.lastActiveAt), lt(user.lastActiveAt, session.updatedAt)),
        ),
      )
  } catch (error) {
    logError("last active stamp failed:", error)
  }
}
