---
name: sync-ignore
description: Mirror .gitignore to .dockerignore. Use whenever a .gitignore entry is added or removed, or when auditing a bloated Docker build context.
source: local
---

# Ignore Sync

`.dockerignore` does not inherit from `.gitignore`. Whatever git ignores but `.dockerignore` misses still enters the Docker build context (`COPY . .` in the `prepare` stage of `web/next/Dockerfile` and `api/hono/Dockerfile`), and on this repo that has meant gigabytes: `web/next/.next` alone hit 3GB and `.turbo` 23GB.

## The two files are mirrors

`.gitignore` is the source of truth and `.dockerignore` follows it line for line, written by `bun run sync:ignore` (`packages/scripts/src/sync-ignore.ts`), so an edit goes to `.gitignore` alone. Every ignore rule and every shared `!` un-ignore (e.g. `!.yarn/patches`) lives in the shared body of both: same entry, same section, same order, same commit.

The script writes two sanctioned divergences:

- **The `**/` prefix.** Docker matches each pattern from the build context's root, while git matches a pattern with no slash before its end at any depth ([Build context](https://docs.docker.com/build/concepts/context/)). So `.dockerignore` writes each folder pattern git matches at any depth with a `**/` prefix (`node_modules/` becomes `**/node_modules/`), which keeps every workspace's `.next`, `dist` and `node_modules` out of the context. A pattern git anchors to the root, one with a slash before its end (`web/next/content/docs/meta.json`), stays as written, and so does a file pattern (`next-env.d.ts`). A pattern with no trailing slash gets the prefix only when the script's `ANY_DEPTH` names it: `.env*`, so env files in subfolders stay out of the Docker build, and the folder `.vercel`.
- **The labeled tail** at the end of each file, for a git-only or docker-only override. The script drops `.gitignore`'s tail, from its `# git overrides` line on, and writes its own `DOCKER_TAIL`: `# docker overrides`, `.git`, and `!**/.env.example`. `.git` stays out of the context since the images build from `turbo prune`'s output, which holds none. A docker-only override goes in `DOCKER_TAIL`.

## .env stays out of the context

Real `.env*` files, in subfolders too, never enter the Docker context (`**/.env*`). Each build mounts the host file as a required BuildKit secret (`--mount=type=secret,id=dotenv,target=/app/.env,required=true`; compose supplies it via `secrets.dotenv.file: .env`), so it is validated in full during the build yet never lands in a layer. A diff that re-includes `.env*` to feed a builder-stage `COPY` is drift; sync it away.

## Sync

After any `.gitignore` edit, run:

```bash
bun run sync:ignore
```

Done when `bun run sync:ignore --check` exits 0. The pre-commit hook runs the script whenever `.gitignore` or the script is staged, and stages `.dockerignore`; CI runs it through `bun run sync --check`, so a hand edit to `.dockerignore` fails the pull request.
