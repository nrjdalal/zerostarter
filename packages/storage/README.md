# @packages/storage

File storage behind one small interface, with an S3 store (AWS S3, Cloudflare R2 or any S3-compatible service) and a local-disk store. It reads no environment variable and imports no app code.

```ts
import { createStorage } from "@packages/storage"

const storage = createStorage(
  { accessKeyId, bucket, endpoint, region, secretAccessKey },
  { baseUrl: "http://localhost:4000/api/files", dir: ".uploads" },
)

await storage?.put("avatars/user/1.webp", bytes, "image/webp")
const file = await storage?.get("avatars/user/1.webp") // { body, size, type } or null
const link = await storage?.url("avatars/user/1.webp", { expiresIn: 60 })
await storage?.delete("avatars/user/1.webp")
```

- `createStorage` returns the S3 store when `bucket` and both keys are set, else the local store when its options are given, else `null`. `createS3Storage` and `createLocalStorage` make one directly.
- A key is slash-separated segments of letters, digits, `_`, `-` and `.`, none starting with a dot. Any other key throws.
- On S3, `url` is a signed GET, 600 seconds by default. On local disk it is `baseUrl` plus the key, unsigned, so the app serves that path.
- Both stores are [files-sdk](https://files-sdk.dev) adapters behind the same four methods. A refused request throws files-sdk's `FilesError`, with the store's own code on `cause`; only a missing object reads as `null`.
- The local store is files-sdk's `fs` adapter, for local dev alone. It writes a `.meta.json` file beside each object to keep its type.

## Engines

The S3 store is files-sdk's `s3-fetch` engine: it signs with [aws4fetch](https://github.com/mhart/aws4fetch), uses path-style URLs, needs no `@aws-sdk/*` package and never adds a host's `AWS_SESSION_TOKEN` to the keys you pass. With both stores it adds about 155 KB minified (49 KB gzipped) to a bundle.

files-sdk's `s3` adapter, on the AWS SDK, adds what the fetch engine cannot do, such as a presigned browser upload with a size cap, multipart and resumable uploads. It needs the `@aws-sdk/*` packages and brings a much larger bundle (about 232 KB gzipped) with a slower cold start, so take it when a feature needs one of those.
