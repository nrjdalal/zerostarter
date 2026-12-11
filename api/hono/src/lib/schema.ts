import { z } from "zod"

// WHY: every route answers a timestamp as an ISO 8601 string, so its format and example are stated once.
export const isoTimestamp = (example: string) => z.string().meta({ example, format: "date-time" })
