import { z } from "zod"

import "@/load-dotenv"
import { defineEnv } from "@/lib/define-env"

export const env = defineEnv({
  server: {
    FILES_DIR: z.string().min(1).optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ENDPOINT: z.url().optional(),
    S3_REGION: z.string().min(1).default("us-east-1"),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  },
})
