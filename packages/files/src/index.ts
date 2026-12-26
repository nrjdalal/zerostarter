import { isLocal, isTest } from "@packages/env"
import { env } from "@packages/env/files"
import { Files } from "files-sdk"
import { fs } from "files-sdk/fs"
import { s3Fetch } from "files-sdk/s3-fetch"
import { resolve } from "pathe"

export const createFiles = (config: typeof env) => {
  const { S3_ACCESS_KEY_ID, S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_SECRET_ACCESS_KEY } = config
  if (S3_ACCESS_KEY_ID && S3_BUCKET && S3_SECRET_ACCESS_KEY) {
    const adapter = s3Fetch({
      accessKeyId: S3_ACCESS_KEY_ID,
      bucket: S3_BUCKET,
      endpoint: S3_ENDPOINT ?? `https://s3.${S3_REGION}.amazonaws.com`,
      forcePathStyle: true,
      region: S3_REGION,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
    })
    return new Files({ adapter })
  }
  const root = config.FILES_DIR ?? (isLocal(config.NODE_ENV) ? "../../.uploads" : undefined)
  return root ? new Files({ adapter: fs({ root: resolve(root) }) }) : null
}

export const files = createFiles(env)

if (!files && !isTest(env.NODE_ENV)) {
  console.warn(
    "[files] uploads are off: set S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or FILES_DIR",
  )
}
