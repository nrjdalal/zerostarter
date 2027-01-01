import { MAX_ACCOUNT_NAME } from "@packages/config/limits"
import { account, db, logError, user } from "@packages/db"
import { and, desc, eq } from "drizzle-orm"
import { z } from "zod"

const claims = z.object({ name: z.string().trim().min(1).max(MAX_ACCOUNT_NAME) })

// WHY: the library leaves an empty name as it is when a person who came by a code uses Google later, and its own switch for that writes over a typed name too. This runs once the session is there, so a refused sign-in writes nothing. The token is safe to read without its signature: our server got it from Google itself, or the library checked it when a browser sent it.
export const takeGoogleName = async ({ userId }: { userId: string }) => {
  try {
    const nameless = and(eq(user.id, userId), eq(user.name, ""))
    const [google] = await db
      .select({ idToken: account.idToken })
      .from(account)
      .innerJoin(user, eq(user.id, account.userId))
      .where(and(nameless, eq(account.providerId, "google")))
      .orderBy(desc(account.updatedAt))
      .limit(1)
    const payload = google?.idToken?.split(".")[1]
    if (!payload) return
    const { data } = claims.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString()))
    if (data) await db.update(user).set(data).where(nameless)
  } catch (error) {
    logError("the name from Google was not saved:", error)
  }
}
