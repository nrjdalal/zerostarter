import {
  DELETE_ACCOUNT_RUN_LIMIT,
  DELETE_ACCOUNT_SIGN_IN_AGE,
  DELETE_ACCOUNT_WAIT,
} from "@packages/config/limits"
import { db, logError, member, organization, team, teamMember, user } from "@packages/db"
import type { Transaction } from "@packages/db"
import { ACCOUNT_DELETED, SIGN_IN_AGAIN } from "@packages/shared/errors"
import type { ErrorCode } from "@packages/shared/errors"
import { APIError } from "better-auth/api"
import { and, asc, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm"

import { isBanned, isClosed } from "@/access"

type Asker = { createdAt: Date | string; impersonatedBy?: string | null; userId: string }
type Refusal = { code: ErrorCode; message: string }

type Checked = {
  alone: string[]
  refusal?: Refusal
  self?: Pick<typeof user.$inferSelect, "banned" | "deleteAt" | "email" | "id" | "role">
}

const refused = (code: ErrorCode, message: string): { refusal: Refusal } => ({
  refusal: { code, message },
})

// WHY: the request and the deletion ask the same questions, each under locks that its own write shares.
const check = async (tx: Transaction, id: string): Promise<Checked> => {
  // WHY: the owners and the account lock in id order, as the console's own writes do, so of the last two owners the second one waits and then reads the first one gone.
  const accounts = await tx
    .select({
      id: user.id,
      banned: user.banned,
      email: user.email,
      role: user.role,
      deleteAt: user.deleteAt,
    })
    .from(user)
    .where(or(eq(user.role, "owner"), eq(user.id, id)))
    .orderBy(asc(user.id))
    .for("update")
  const self = accounts.find((account) => account.id === id)
  if (self && isBanned(self)) {
    return { alone: [], self, ...refused("DELETE_REFUSED", "A blocked account can't be deleted.") }
  }
  // WHY: an owner who waits for their own deletion counts as gone, so nobody becomes the last one while they wait.
  const another = accounts.some((one) => one.id !== id && !isBanned(one) && !one.deleteAt)
  if (self?.role === "owner" && !another) {
    return {
      alone: [],
      self,
      ...refused("DELETE_REFUSED", "Make someone else a console owner first."),
    }
  }

  const organizations = await tx
    .select({ id: organization.id, name: organization.name, role: member.role })
    .from(organization)
    .innerJoin(member, and(eq(member.organizationId, organization.id), eq(member.userId, id)))
    .orderBy(asc(organization.id))
    .for("update", { of: organization })
  const others = await tx
    .select({
      id: member.organizationId,
      owned: sql<boolean>`bool_or('owner' = any(string_to_array(${member.role}, ',')) and not coalesce(${user.banned}, false) and ${user.deleteAt} is null)`,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        inArray(
          member.organizationId,
          organizations.map((row) => row.id),
        ),
        ne(member.userId, id),
      ),
    )
    .groupBy(member.organizationId)
  const owned = new Map(others.map((row) => [row.id, row.owned]))
  const led = organizations.filter(
    (row) => row.role.split(",").includes("owner") && owned.get(row.id) === false,
  )
  if (led.length > 0) {
    const names = led.map((row) => row.name).join(", ")
    return {
      alone: [],
      self,
      ...refused("ONLY_ORGANIZATION_OWNER", `You are the only owner of ${names}.`),
    }
  }
  const alone = organizations.filter((row) => !owned.has(row.id)).map((row) => row.id)
  return { alone, self }
}

const erase = async (tx: Transaction, id: string, alone: string[]) => {
  await tx.delete(organization).where(inArray(organization.id, alone))
  const seats = await tx
    .delete(teamMember)
    .where(eq(teamMember.userId, id))
    .returning({ teamId: teamMember.teamId })
  await tx
    .update(team)
    .set({ memberCount: sql`${team.memberCount} - 1` })
    .where(
      and(
        gt(team.memberCount, 0),
        inArray(
          team.id,
          seats.map((seat) => seat.teamId),
        ),
      ),
    )
  await tx.delete(user).where(eq(user.id, id))
}

export const requestDeletion = async (
  { createdAt, impersonatedBy, userId }: Asker,
  typedEmail: string,
) =>
  db.transaction(async (tx) => {
    const { refusal, self } = await check(tx, userId)
    // WHY: the server checks the typed email too, before any other answer.
    if (typedEmail.trim().toLowerCase() !== self?.email.toLowerCase()) {
      return refused("EMAIL_MISMATCH", "Type your own email address.")
    }
    if (impersonatedBy) {
      return refused("DELETE_REFUSED", "Only this person can delete their account.")
    }
    if (Date.now() - new Date(createdAt).getTime() > DELETE_ACCOUNT_SIGN_IN_AGE) {
      return refused("SESSION_NOT_FRESH", SIGN_IN_AGAIN)
    }
    if (refusal) return { refusal }
    // WHY: a second request leaves the time of the first one.
    if (self.deleteAt) return { deleteAt: self.deleteAt }
    const deleteAt = new Date(Date.now() + DELETE_ACCOUNT_WAIT)
    await tx.update(user).set({ deleteAt }).where(eq(user.id, userId))
    return { deleteAt }
  })

export const keepAccount = async ({ impersonatedBy, userId }: Asker) => {
  if (impersonatedBy) return refused("DELETE_REFUSED", "Only this person can keep their account.")
  const [kept] = await db
    .update(user)
    .set({ deleteAt: null })
    .where(and(eq(user.id, userId), or(isNull(user.deleteAt), gt(user.deleteAt, new Date()))))
    .returning({ deleteAt: user.deleteAt })
  return kept ?? refused("DELETE_REFUSED", ACCOUNT_DELETED)
}

const finishDeletion = async (id: string) => {
  try {
    const done = await db.transaction(async (tx) => {
      const { alone, refusal, self } = await check(tx, id)
      // WHY: read again under the lock, so Keep my account and a ban in the last second both count.
      if (!self || !isClosed(self)) return
      if (refusal) await tx.update(user).set({ deleteAt: null }).where(eq(user.id, id))
      else await erase(tx, id, alone)
      return { email: self.email, refusal }
    })
    if (!done) return
    if (done.refusal) {
      const { code, message } = done.refusal
      // WHY: the sentence can name an organization, and the log holds no names.
      logError(`[finish-deletions] ${id} stays: ${code === "DELETE_REFUSED" ? message : code}`)
      return
    }
    // WHY: only a deleted account gets this far, so a project's own cleanup and its last mail go here.
  } catch (error) {
    logError(`[finish-deletions] ${id} failed:`, error)
    // WHY: to the end of the line, so an account that always fails never holds up the ones behind it.
    const now = new Date()
    await db
      .update(user)
      .set({ deleteAt: now })
      .where(and(eq(user.id, id), lte(user.deleteAt, now)))
      .catch((failure) => logError(`[finish-deletions] ${id} failed:`, failure))
  }
}

export const finishDeletions = async () => {
  try {
    await db.transaction(async (tx) => {
      // WHY: one run at a time over all servers; the lock ends with this transaction, so also when the server dies.
      const [lock] = await tx.execute<{ free: boolean }>(
        sql`select pg_try_advisory_xact_lock(hashtext('finish-deletions')) as free`,
      )
      if (!lock.free) return
      const due = await tx
        .select({ id: user.id })
        .from(user)
        .where(lte(user.deleteAt, new Date()))
        .orderBy(asc(user.deleteAt), asc(user.id))
        .limit(DELETE_ACCOUNT_RUN_LIMIT + 1)
      for (const { id } of due.slice(0, DELETE_ACCOUNT_RUN_LIMIT)) await finishDeletion(id)
      if (due.length > DELETE_ACCOUNT_RUN_LIMIT) {
        logError("[finish-deletions] more accounts are due, and the next run takes them")
      }
    })
  } catch (error) {
    logError("[finish-deletions] failed:", error)
  }
}

// WHY: a person can come back between the closing and the next run, and then starts with a new account.
export const finishOnSignIn = async (id: string) => {
  const read = () => db.select({ deleteAt: user.deleteAt }).from(user).where(eq(user.id, id))
  const [account] = await read()
  if (!account || !isClosed(account)) return
  await finishDeletion(id)
  const [left] = await read()
  if (!left || isClosed(left)) {
    throw new APIError("FORBIDDEN", { code: "ACCOUNT_DELETED", message: ACCOUNT_DELETED })
  }
}
