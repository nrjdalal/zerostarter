import { isLocal } from "@packages/env"
import { env } from "@packages/env/api-hono"
import { Files, FilesError } from "files-sdk"
import { fs } from "files-sdk/fs"
import { s3Fetch } from "files-sdk/s3-fetch"
import { resolve } from "pathe"

type StorageEnv = Pick<
  typeof env,
  | "HONO_APP_URL"
  | "NODE_ENV"
  | "S3_ACCESS_KEY_ID"
  | "S3_BUCKET"
  | "S3_ENDPOINT"
  | "S3_REGION"
  | "S3_SECRET_ACCESS_KEY"
>

// WHY: S3 needs the bucket and both keys, and only local dev has a disk that outlives a request
export const pickStorageAdapter = (config: StorageEnv) => {
  const {
    S3_ACCESS_KEY_ID: accessKeyId,
    S3_BUCKET: bucket,
    S3_REGION: region,
    S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = config
  if (accessKeyId && bucket && secretAccessKey) {
    // WHY: s3-fetch takes no AWS_SESSION_TOKEN beside explicit keys, where bun-s3 adds a host's
    return s3Fetch({
      accessKeyId,
      bucket,
      defaultUrlExpiresIn: 600,
      endpoint: config.S3_ENDPOINT ?? `https://s3.${region}.amazonaws.com`,
      forcePathStyle: true,
      region,
      secretAccessKey,
    })
  }
  if (!isLocal(config.NODE_ENV)) return null
  return fs({ root: resolve(process.cwd(), "../../.uploads") })
}

const adapter = pickStorageAdapter(env)
export const files = adapter && new Files({ adapter })

export type { Files }

// WHY: files-sdk calls any 404 NotFound, a missing bucket included, so the store's own code decides
export const missingFileAsNull = (error: unknown) => {
  const code = error instanceof FilesError && (error.cause as { code?: string } | undefined)?.code
  if (code === "ENOENT" || code === "NoSuchKey") return null
  throw error
}

export * from "@/records"
export * from "@/store"
export * from "@/transform"
