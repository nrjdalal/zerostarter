import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { z } from "zod"

// WHY: every admin list spreads this, so a cap stated once cannot drift between two routes; each route adds its own sort enum and facets.
export const listQueryShape = {
  dir: z.enum(["asc", "desc"]).default("desc").meta({ example: "asc" }),
  page: z.coerce.number().int().min(1).max(10000).default(1).meta({ example: 2 }),
  perPage: z.coerce.number().int().min(1).max(100).default(10).meta({ example: 25 }),
  q: z.string().trim().max(MAX_EMAIL_LENGTH).optional().meta({ example: "ada" }),
}

// The fields every list answers alongside its collection. API Conventions carries the argument for the shape.
export const pagingFields = {
  hasNextPage: z.boolean().meta({ example: true }),
  page: z.number().meta({ example: 2 }),
  perPage: z.number().meta({ example: 25 }),
  total: z.number().meta({ example: 80 }),
}

// A count query answers [{ value }] or nothing at all, and every list here reads it the same way.
export const countedTotal = (counted: { value: number }[]) => (counted[0] ? counted[0].value : 0)

// The end signal, computed where the numbers are known rather than left to a caller counting what it has loaded against a total that can move underneath it.
export const paging = (input: { page: number; perPage: number; total: number }) => ({
  hasNextPage: input.page * input.perPage < input.total,
  page: input.page,
  perPage: input.perPage,
  total: input.total,
})
