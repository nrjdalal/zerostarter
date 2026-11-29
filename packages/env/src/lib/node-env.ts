import { z } from "zod"

export const NODE_ENV = z.enum(["local", "development", "test", "staging", "production"])

export type NodeEnv = z.infer<typeof NODE_ENV>
