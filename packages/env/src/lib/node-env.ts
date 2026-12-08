import { z } from "zod"

// KEEP ORDER: environments in promotion order, local to production
export const NODE_ENV = z.enum(["local", "development", "test", "staging", "production"])

export type NodeEnv = z.infer<typeof NODE_ENV>
