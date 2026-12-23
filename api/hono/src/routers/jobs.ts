import { db, session } from "@packages/db"
import { lt } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { route } from "@/lib/route"
import { requireCronSecret } from "@/middlewares"

// WHY: a job is a GET here plus its `schedules` entry in api/hono/vercel.json, which Vercel and scheduleJobs both read; the entry names GET, since Vercel sends POST without it.
export const jobsRouter = new Hono().use("*", requireCronSecret).get(
  "/prune-sessions",
  ...route({
    description:
      "Delete the sessions past their expiry. Better Auth removes an expired session only when its cookie comes back, so one whose user never returns stays until this runs.",
    errors: ["auth"],
    ok: z.object({ deleted: z.number().meta({ example: 3 }) }),
    sample: `const { data, error } = await unwrap(apiClient.jobs["prune-sessions"].$get())`,
    tags: ["Jobs"],
  }),
  async (c) => {
    const deleted = await db
      .delete(session)
      .where(lt(session.expiresAt, new Date()))
      .returning({ id: session.id })
    return c.json({ data: { deleted: deleted.length } })
  },
)
