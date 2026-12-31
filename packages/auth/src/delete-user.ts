import { DELETE_ACCOUNT_SIGN_IN_AGE } from "@packages/config/limits"
import { db, file, member, organization, team, teamMember, user } from "@packages/db"
import { removeStored } from "@packages/files"
import { SIGN_IN_AGAIN } from "@packages/shared/errors"
import type { GenericEndpointContext } from "better-auth"
import { APIError } from "better-auth/api"
import { and, asc, eq, gt, inArray, ne, or, sql } from "drizzle-orm"

import { isBanned } from "@/access"

// WHY: Better Auth runs its own delete after this hook and outside any lock, so the guards and the delete share one transaction here, and its delete then finds nothing left to do.
export const deleteUser = async (
  { id }: { id: string },
  context: GenericEndpointContext | null,
) => {
  const session = context?.context.session?.session
  if (session?.impersonatedBy) {
    throw new APIError("FORBIDDEN", {
      code: "DELETE_REFUSED",
      message: "Only this person can delete their account.",
    })
  }
  // WHY: freshAge is 0 for the device list, which turns off Better Auth's own check of the sign-in's age here.
  if (
    session?.userId === id &&
    Date.now() - new Date(session.createdAt).getTime() > DELETE_ACCOUNT_SIGN_IN_AGE
  ) {
    throw new APIError("FORBIDDEN", {
      code: "SESSION_NOT_FRESH",
      message: SIGN_IN_AGAIN,
    })
  }
  const stored = await db.transaction(async (tx) => {
    // WHY: the owners and the account lock in id order, as the console's own writes do, so of the last two owners the second one waits and then reads the first one gone.
    const accounts = await tx
      .select({ id: user.id, banned: user.banned, role: user.role })
      .from(user)
      .where(or(eq(user.role, "owner"), eq(user.id, id)))
      .orderBy(asc(user.id))
      .for("update")
    const self = accounts.find((account) => account.id === id)
    if (!self) return []
    if (isBanned(self)) {
      throw new APIError("FORBIDDEN", {
        code: "DELETE_REFUSED",
        message: "A blocked account can't be deleted.",
      })
    }
    const owners = accounts.filter((account) => account.role === "owner" && !isBanned(account))
    if (owners.length === 1 && owners[0].id === id) {
      throw new APIError("FORBIDDEN", {
        code: "DELETE_REFUSED",
        message: "Make someone else a console owner first.",
      })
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
        owned: sql<boolean>`bool_or('owner' = any(string_to_array(${member.role}, ',')) and not coalesce(${user.banned}, false))`,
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
      throw new APIError("FORBIDDEN", {
        code: "ONLY_ORGANIZATION_OWNER",
        message: `You are the only owner of ${names}.`,
      })
    }
    const alone = organizations.filter((row) => !owned.has(row.id)).map((row) => row.id)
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
    const rows = await tx.select().from(file).where(eq(file.userId, id))
    await tx.delete(user).where(eq(user.id, id))
    return rows
  })
  await removeStored(stored)
}
