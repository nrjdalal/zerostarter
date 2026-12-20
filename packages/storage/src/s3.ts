import { s3Fetch } from "files-sdk/s3-fetch"

import { fromAdapter } from "@/files"
import type { Storage } from "@/types"

export type S3Config = {
  accessKeyId: string
  bucket: string
  endpoint?: string
  region: string
  secretAccessKey: string
}

// WHY: the fetch engine takes no AWS_SESSION_TOKEN beside explicit keys, where Bun.s3 adds a host's
export const createS3Storage = ({ endpoint, ...config }: S3Config): Storage =>
  fromAdapter(
    s3Fetch({
      ...config,
      defaultUrlExpiresIn: 600,
      endpoint: endpoint ?? `https://s3.${config.region}.amazonaws.com`,
      forcePathStyle: true,
    }),
  )
