# Node API index

Per-file inventory of every Node built-in used in the repo, for the [`runtime-apis`](SKILL.md) skill.
Snapshot: 2026-12-21. Regenerate with the `rg "node:..."` command in `SKILL.md`.

The `Runtime` column drives the rule: **Node**, **Both** and **Build** files stay on `node:` (no `Bun.*`);
**Bun** files may move a call to a `Bun.*` equivalent where one exists. `web/next` is **Both**: `next dev`
runs under the system Node while Docker and Vercel serve it under Bun.

| File | Runtime | `node:` modules (APIs used) |
| --- | --- | --- |
| `.github/workflows/auto-labeler.yml` | Node | `node:child_process`, `node:fs`, `node:path` (via `require`, `actions/github-script`) |
| `packages/auth/tsdown.config.ts` | Build | `node:fs` (existsSync, readFileSync) |
| `packages/cli/bin/commands/_args.ts` | Node | `node:util` (parseArgs, ParseArgsConfig) |
| `packages/cli/bin/commands/_bun.ts` | Node | `node:os` (homedir) |
| `packages/cli/bin/commands/_prompt.ts` | Node | `node:readline` (emitKeypressEvents); `node:readline/promises` (createInterface) |
| `packages/cli/bin/commands/init.ts` | Node | `node:fs` (existsSync, readdirSync, readFileSync) |
| `packages/cli/src/db.ts` | Node | `node:crypto` (randomBytes); `node:timers/promises` (setTimeout) |
| `packages/cli/src/io.ts` | Node | `node:fs` (existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync) |
| `packages/cli/src/skills.ts` | Node | `node:crypto` (createHash); `node:fs` (readdirSync) |
| `packages/cli/src/vendor/nano-spawn.ts` | Node | `node:child_process` (spawn, SpawnOptions); `node:fs/promises` (access); `node:stream` (Readable, type only) |
| `packages/config/tsdown.config.ts` | Build | `node:fs/promises` (readFile, writeFile); `node:util` (isDeepStrictEqual) |
| `packages/env/tsdown.config.ts` | Build | `node:child_process` (execSync) |
| `packages/scripts/src/clean.ts` | Bun | `node:fs/promises` (readdir, rm) |
| `packages/scripts/src/shadcn-css.ts` | Bun | `node:fs/promises` (rm) |
| `packages/scripts/src/skills-manager.ts` | Bun | `node:crypto` (createHash) |
| `packages/scripts/src/standalone-assets.ts` | Bun | `node:fs` (cpSync, existsSync, rmSync) |
| `packages/scripts/src/sync-env.ts` | Bun | `node:fs` (readFileSync) |
| `packages/scripts/src/sync-schema.ts` | Bun | `node:fs` (cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync) |
| `packages/scripts/src/sync-shadcn.ts` | Bun | `node:fs/promises` (rm) |
| `packages/scripts/src/sync.ts` | Bun | `node:fs` (readdirSync) |
| `packages/shared/tsdown.config.ts` | Build | `node:fs/promises` (writeFile); `node:util` (isDeepStrictEqual) |
| `.tests/api/hono/src/lib/server.test.ts` | Bun | `node:http` (Server, type only) |
| `.tests/github/patches/next@16.5.3.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/github/workflows/auto-labeler.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/oxlintrc.test.ts` | Bun | `node:fs` (symlinkSync) |
| `.tests/packages/cli/bin/commands/_prompt.test.ts` | Bun | `node:stream` (PassThrough) |
| `.tests/packages/cli/bin/commands/init.test.ts` | Bun | `node:fs` (mkdirSync, writeFileSync) |
| `.tests/packages/cli/bin/commands/reinit.test.ts` | Bun | `node:fs` (readFileSync, writeFileSync); `node:util` (stripVTControlCharacters) |
| `.tests/packages/cli/bin/commands/sync-project.test.ts` | Bun | `node:fs` (chmodSync, existsSync, readFileSync, rmSync); `node:util` (stripVTControlCharacters) |
| `.tests/packages/cli/bin/commands/sync.test.ts` | Bun | `node:fs` (cpSync, existsSync, readFileSync, rmSync, writeFileSync); `node:util` (stripVTControlCharacters) |
| `.tests/packages/cli/command.ts` | Bun | `node:fs` (writeFileSync); `node:util` (stripVTControlCharacters) |
| `.tests/packages/cli/src/convert.test.ts` | Bun | `node:fs` (readFileSync) |
| `.tests/packages/cli/src/db.test.ts` | Bun | `node:fs` (readFileSync, writeFileSync) |
| `.tests/packages/cli/src/fork-layout.test.ts` | Bun | `node:fs` (readFileSync) |
| `.tests/packages/cli/src/git.test.ts` | Bun | `node:fs` (existsSync, mkdirSync, readFileSync, writeFileSync) |
| `.tests/packages/cli/src/io.test.ts` | Bun | `node:fs` (writeFileSync) |
| `.tests/packages/cli/src/skills.test.ts` | Bun | `node:fs` (rmSync) |
| `.tests/packages/cli/src/vendor/nano-spawn.test.ts` | Bun | `node:fs` (mkdirSync, writeFileSync) |
| `.tests/packages/config/tsdown.config.test.ts` | Bun | `node:fs` (cpSync, symlinkSync) |
| `.tests/packages/exports.test.ts` | Bun | `node:fs` (readFileSync) |
| `.tests/packages/mirrors.test.ts` | Bun | `node:fs` (existsSync, readFileSync, readdirSync) |
| `.tests/packages/scripts/src/check-citations.test.ts` | Bun | `node:fs` (mkdirSync, writeFileSync) |
| `.tests/packages/scripts/src/check-comments.test.ts` | Bun | `node:fs` (rmSync, writeFileSync) |
| `.tests/packages/scripts/src/clean.test.ts` | Bun | `node:fs` (chmodSync, existsSync, mkdirSync, writeFileSync) |
| `.tests/packages/scripts/src/commit-msg.test.ts` | Bun | `node:fs` (writeFileSync) |
| `.tests/packages/scripts/src/deps-manager.test.ts` | Bun | `node:fs` (mkdirSync, writeFileSync) |
| `.tests/packages/scripts/src/e2e-env.test.ts` | Bun | `node:fs` (readFileSync, writeFileSync) |
| `.tests/packages/scripts/src/shadcn-conform.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/packages/scripts/src/shadcn-css.test.ts` | Bun | `node:fs` (existsSync, mkdirSync, rmSync, writeFileSync) |
| `.tests/packages/scripts/src/standalone-assets.test.ts` | Bun | `node:fs` (existsSync, mkdirSync, readFileSync, writeFileSync) |
| `.tests/packages/scripts/src/sync-config.test.ts` | Bun | `node:fs` (cpSync, mkdirSync, symlinkSync) |
| `.tests/packages/scripts/src/sync-deps.test.ts` | Bun | `node:fs` (mkdirSync, writeFileSync) |
| `.tests/packages/scripts/src/sync-env.test.ts` | Bun | `node:fs` (cpSync, writeFileSync) |
| `.tests/packages/scripts/src/sync-features.test.ts` | Bun | `node:fs` (mkdirSync, writeFileSync) |
| `.tests/packages/scripts/src/sync-schema.test.ts` | Bun | `node:fs` (cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync) |
| `.tests/packages/scripts/src/sync-shadcn.test.ts` | Bun | `node:fs` (chmodSync, existsSync, mkdirSync, writeFileSync) |
| `.tests/packages/shared/tsdown.config.test.ts` | Bun | `node:fs` (cpSync, symlinkSync) |
| `.tests/root.test.ts` | Bun | `node:fs` (existsSync) |
| `.tests/tmp.test.ts` | Bun | `node:fs` (existsSync, writeFileSync) |
| `.tests/tmp.ts` | Bun | `node:fs` (mkdtempSync, realpathSync, rmSync); `node:os` (tmpdir) |
| `.tests/web/next/cache-handler.test.ts` | Bun | `node:fs` (existsSync); `node:module` (createRequire) |
| `.tests/web/next/content/docs/resources/ai-skills.test.ts` | Bun | `node:fs` (existsSync, readFileSync, readdirSync) |
| `.tests/web/next/next.config.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/postcss.config.test.ts` | Bun | `node:fs` (symlinkSync); `node:module` (createRequire) |
| `.tests/web/next/source.config.render.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/components/common/confirm-dialog.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/components/common/navbar.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/components/data-table.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/components/marketing/api-status.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/components/ui/button.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/components/ui/toast.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/lib/auth/index.test.ts` | Bun | `node:module` (createRequire) |
| `.tests/web/next/src/lib/data-table-layout.test.ts` | Bun | `node:module` (createRequire) |
| `web/next/next.config.ts` | Both | `node:fs` (readFileSync) |
| `web/next/postcss.config.mjs` | Both | `node:fs` (readFileSync, readdirSync, statSync) |
| `web/next/src/app/layout.tsx` | Both | `node:fs` (existsSync) |

## Convertible to `Bun.*` (Bun-only files)

Nothing remains. The last two (`execFileSync` in `ensure-remote-branches.ts`; `execFileSync`, `readFileSync`,
`writeFileSync` in `shadcn-customize.ts`) moved to `Bun.spawnSync`, `Bun.file` and `Bun.write` in 2026-08.
What is left on a Bun-only file is `node:os` or the directory half of `node:fs`, which Bun's
own docs route to `node:` ("for operations they don't cover, such as `mkdir` or `readdir`, use `node:fs`"),
plus two deliberate keeps: `skills-manager.ts`'s `createHash` and CRLF replace mirror the CLI's (Node)
ledger digest, and the CLI tests mirror the CLI's `node:` style on purpose.
