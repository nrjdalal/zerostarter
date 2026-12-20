import { isLocal } from "@packages/env"
import { env } from "@packages/env/api-hono"
import { createStorage } from "@packages/storage"
import { resolve } from "pathe"

// WHY: only local dev has a disk that outlives a request; null turns uploads off
export const storage = createStorage(
  {
    accessKeyId: env.S3_ACCESS_KEY_ID,
    bucket: env.S3_BUCKET,
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  },
  isLocal(env.NODE_ENV)
    ? {
        baseUrl: `${env.HONO_APP_URL}/api/files`,
        dir: resolve(process.cwd(), "../../.uploads"),
      }
    : undefined,
)
