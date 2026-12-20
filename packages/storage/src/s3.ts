import { AwsClient } from "aws4fetch"

import { assertKey } from "@/key"
import type { Storage } from "@/types"

export type S3Config = {
  accessKeyId: string
  bucket: string
  endpoint?: string
  region: string
  secretAccessKey: string
}

export const createS3Storage = (config: S3Config): Storage => {
  const { accessKeyId, bucket, region, secretAccessKey } = config
  // WHY: aws4fetch reads no env var, where Bun.s3 adds a host's AWS_SESSION_TOKEN to explicit keys
  const client = new AwsClient({ accessKeyId, region, secretAccessKey, service: "s3" })
  const endpoint = (config.endpoint ?? `https://s3.${region}.amazonaws.com`).replace(/\/$/, "")
  const urlFor = (key: string) => `${endpoint}/${bucket}/${assertKey(key)}`

  // WHY: only a missing object is null; a missing bucket or a refused key throws
  const send = async (key: string, method: string, init?: RequestInit) => {
    const response = await client.fetch(urlFor(key), { ...init, method })
    if (response.ok) return response
    const detail = await response.text()
    if (method === "GET" && response.status === 404 && detail.includes("NoSuchKey")) return null
    throw new Error(`Storage ${method} ${key} failed: ${response.status} ${detail}`)
  }

  return {
    delete: async (key) => {
      await send(key, "DELETE")
    },
    get: async (key) => {
      const response = await send(key, "GET")
      if (!response?.body) return null
      return {
        body: response.body,
        size: Number(response.headers.get("content-length")),
        type: response.headers.get("content-type") ?? "application/octet-stream",
      }
    },
    put: async (key, body, type) => {
      await send(key, "PUT", {
        body: body as Uint8Array<ArrayBuffer>,
        headers: { "content-type": type },
      })
    },
    url: async (key, { expiresIn = 600 } = {}) => {
      const url = new URL(urlFor(key))
      url.searchParams.set("X-Amz-Expires", String(expiresIn))
      return (await client.sign(url.href, { aws: { signQuery: true } })).url
    },
  }
}
