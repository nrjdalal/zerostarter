---
name: gh-commit
description: Create atomic commits in the conventional format. Use when the user asks to commit or save changes.
source: local
---

# Git Commit

ATOMIC commits, conventional format. Stage and commit only; never push unless the user explicitly asks.

## 1. Inspect

```bash
git status --short
git diff
git diff --staged
```

Read the staged and unstaged changes before deciding what belongs together.

## 2. Stage

One logical unit per commit (ATOMIC): split unrelated changes into separate commits so every staged file belongs to the same unit.

```bash
git add <paths>
```

## 3. Commit

```bash
git commit -m "<type>(<scope>): <subject>"
```

| Element     | Rule                                                                                                                                                                                     |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**    | `feat`, `fix`, `refactor`, `docs`, `chore`, `test`, `perf`, `style`, `build`, `revert`. Type `ci` is RESERVED for pipeline-generated commits (`ci(changelog)`, `ci(version)`) and dropped from the changelog (`changelog.config.json`); real CI work uses `fix(ci)`/`feat(ci)`/`docs(ci)`. Dependency refreshes use `build(deps)`, never `chore(deps)`: changelogen hardcodes dropping non-breaking `chore(deps)` from the changelog, so a release window holding only one can never release (v0.1.25's notes silently lost the cn + zod bump this way). |
| **Scope**   | Optional area in parentheses (package, component, feature).                                                                                                                             |
| **Subject** | Imperative, lowercase, no period. The commit-msg hook rejects a header over 100 chars or a capitalized subject (`subject-case`).                                                          |
| **Body**    | Optional; explain "why", not "what". Wrap lines at 100 (the hook rejects longer).                                                                                                       |

Never add `Co-authored-by` (repo rule). The commit-msg hook runs `packages/scripts/src/commit-msg.ts`, which holds `@commitlint/config-conventional`'s 13 rules; pre-commit regenerates the skills tables in `.agents/skills/README.md` when a skill changed, writes `.dockerignore` from `.gitignore` when `.gitignore` is staged, then formats the staged files with `bun fmt --staged` and lints them with oxlint, and compresses any staged image under `web/next/public`. The build runs in CI, not in the hook.

**Examples**:

```
feat(auth): add OAuth provider support
fix(api): prevent duplicate webhook delivery
refactor(web): extract auth middleware into separate module
docs(readme): update installation steps
build(deps): bump dependencies to latest versions
```

## 4. Push (only when explicitly requested)

Stop after the commit. Push only when the user says "commit and push", "push the changes", or confirms when asked.

## Notes

- Never commit directly to canary (the default branch); branch first, then PR.
- `bun run build` prints the size table only. Refresh the graph svg manually: `bun packages/scripts/src/build-sizes.ts --graph` writes the README copy (`.github/assets/graph-build.svg`) and the site copy (`web/next/public/marketing/graph-build.svg`) from one render; commit both.
- The pre-commit `images` step runs when any image under `web/next/public/` is staged and passes every svg there through svgo (`packages/scripts/src/compress-images.ts`, config in `packages/scripts/src/svgo-config.ts`), so a check that compares such a file with a copy outside `public/` runs the copy through that same config first.
