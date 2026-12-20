# 0004. Uploads go through presets, and each stored file has a row

Status: accepted

## Context

Every upload type needs the same things: a check of what arrived, processing that the user does not wait for, a URL that tells nothing about its owner, and a way to clean up. A route and a storage layout per type would repeat all four, and finding a file by id or by owner from storage alone takes list calls.

## Decision

- Storage is one `files-sdk` instance in `packages/files`: S3 or R2, a local folder in development, and none elsewhere, where the upload routes answer 404.
- One `POST /api/v1/files` takes a `preset` and a `file`. A preset is data in `packages/config/src/files.ts`, which the api and the web both read, with its types, size, transform, `rateLimit`, `maxFiles` and visibility (`api/hono/src/routers/files.ts`).
- The route answers 202 with the file's id before processing. After the reply, the file is transformed into each of its `mimeTypes`, stored, and only then given a row, so an id is readable only when every version is written. The original is never stored (`packages/files/src/store.ts`).
- The `file` table (`packages/db/src/schema/file.ts`) maps an id to its key, preset and `mimeTypes`. Keys are `user/<userId>/v<time>-<preset>-<id>`, so the newest of a preset sorts last by name.
- A public URL is `/api/v1/files/<id>`, a random version 4 UUID, cached as immutable. The read picks the version the `Accept` header names. The owner reads any file of their own at `/api/v1/files/private/<id>`.
- `user.image` takes an uploaded avatar of the user's own, a GitHub or Google avatar, or `null` (`packages/auth/src/user-image.ts`).

## Consequences

A new upload type is one preset, with no new route or table. A file that fails processing leaves no trace beyond a log line, and its id reads 404 for good, so a client polls with a time limit. Every version is stored, so each upload costs one object per type. There is no on-read resizing, signed share link or file listing route.
