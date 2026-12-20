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
- The local store keeps no metadata: `get` reads the type from the key's extension.
- The S3 store signs with [aws4fetch](https://github.com/mhart/aws4fetch) and uses path-style URLs. A refused request throws; only a missing object reads as `null`.
