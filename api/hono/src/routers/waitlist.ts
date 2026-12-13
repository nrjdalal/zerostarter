import { requireFeature, route } from "@packages/api"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { db, waitlist } from "@packages/db"
import { Hono } from "hono"
import { z } from "zod"

import { validated } from "@/lib/error"

const joinSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email().max(MAX_EMAIL_LENGTH))
    .meta({ example: "you@example.com" }),
  // honeypot: humans never see it, bots fill it ("subject" dodges browser autofill)
  subject: z.string().optional().meta({ example: "" }),
})

// social proof: surface the count only once it's real (>= COUNT_MIN), rounded down in COUNT_STEP; below that return 0 so the client hides the badge (no fabricated numbers).
const COUNT_MIN = 10
const COUNT_STEP = 5

export const waitlistRouter = new Hono()
  // 404 both endpoints when the waitlist feature is off; the router stays mounted so a fork can flip the flag on later.
  .use("*", requireFeature("waitlist"))
  .get(
    "/",
    route({
      description:
        "Approximate waitlist count once it passes a display threshold (0 below it), rounded down in steps of 5",
      ok: z.object({ count: z.number().meta({ example: 40 }) }),
      tags: ["Waitlist"],
    }),
    async (c) => {
      const exact = await db.$count(waitlist)
      const count = exact >= COUNT_MIN ? Math.floor(exact / COUNT_STEP) * COUNT_STEP : 0
      return c.json({ data: { count } })
    },
  )
  .post(
    "/",
    route({
      description: "Join the waitlist",
      errors: [400],
      ok: z.object({ message: z.string().meta({ example: "ok" }) }),
      tags: ["Waitlist"],
    }),
    validated("json", joinSchema),
    async (c) => {
      const { email, subject } = c.req.valid("json")
      // honeypot filled => silently accept without storing (bot)
      if (!subject) {
        await db
          .insert(waitlist)
          .values({ email: email.toLowerCase() })
          .onConflictDoNothing({ target: waitlist.email })
      }
      return c.json({ data: { message: "ok" } })
    },
  )
