import { createLocalStorage } from "@/local"
import { createS3Storage } from "@/s3"
import type { S3Config } from "@/s3"
import type { Storage } from "@/types"

export { assertKey } from "@/key"
export { createLocalStorage } from "@/local"
export { createS3Storage } from "@/s3"
export type { S3Config } from "@/s3"
export type { Storage, StoredFile } from "@/types"

// WHY: S3 needs the bucket and both keys, as a social sign-in needs both halves
export const createStorage = (
  config: Partial<S3Config> & Pick<S3Config, "region">,
  local?: Parameters<typeof createLocalStorage>[0],
): Storage | null => {
  const { accessKeyId, bucket, secretAccessKey } = config
  if (accessKeyId && bucket && secretAccessKey) {
    return createS3Storage({ ...config, accessKeyId, bucket, secretAccessKey })
  }
  return local ? createLocalStorage(local) : null
}
