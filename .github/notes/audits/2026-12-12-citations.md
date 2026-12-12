# Citation audit (2026-12-12)

An issue or PR number in a comment or a doc (`#428`, `oven-sh/bun#49600`) tells the reader where a fact came from, not what it is. To act on it they must open GitHub, and the number stays behind after the code it explains has moved on. This audit finds every such citation outside `.github/notes/` and `CHANGELOG.md`, and settles each one. Every row is settled in the PR that adds this file, together with the lint check that stops a new one. Delete this file once that PR has merged.

Method: every `#` followed by a digit in a tracked text file on canary `f3825f6b` (v0.1.57), outside `.github/notes/` and `CHANGELOG.md`, read by hand. Each cited number was looked up on GitHub for its title and state.

## The citations

13 citations on 12 lines. The fate of each is one of three: **dropped**, when the text already states the fact; **reworded**, when the number carried part of the sentence; or **moved** to a `.github/notes/` entry, when its history is worth keeping. None needed moving: each line already says what its number pointed at.

| File:line                                     | Cites                                                                                                                          | Fate                                                                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `turbo.json:47`                               | #428, issue: the health version's sha lags the deployed commit under turbo's cache; #1118, PR: pass `GIT_SHA` through to tasks | Dropped. The comment states both facts.                                                                                         |
| `packages/env/src/lib/constants.ts:12`        | #428, the same issue                                                                                                           | Dropped. The comment states the fact.                                                                                           |
| `packages/scripts/src/shadcn-customize.ts:74` | #566, PR: flush the navbar and sidebars with the background                                                                    | Dropped. The comment states the override.                                                                                       |
| `web/next/src/lib/zod.ts:7`                   | oven-sh/bun#49600, an open Bun issue: `export *` from an external module emits an undeclared binding                           | Reworded: the `WHY:` line states the bug and that Bun 1.4 still has it, so a later Bun tells the reader when to try without it. |
| `.tests/packages/cli/src/convert.test.ts:89`  | #749, issue: sync aborts on a fork that owns `web/next/src/lib/marketing/`                                                     | Reworded: "That leak check is an init invariant."                                                                               |
| `.tests/packages/cli/src/skills.test.ts:58`   | #750, issue: sync overwrites customized skills and restamps their provenance                                                   | Reworded: "A sync overlay once rewrote every skill ..."                                                                         |
| `.tests/packages/cli/src/skills.test.ts:86`   | #750, the same issue                                                                                                           | Reworded: "Sync skips any skill whose source is not this repo."                                                                 |
| `.tests/packages/cli/src/skills.test.ts:227`  | #751, issue: `skills-manager --outdated` always reports DIFFERS in a fork                                                      | Reworded: the sentence opens on "The CLI syncs a fork from main".                                                               |
| `.agents/skills/design/SKILL.md:58`           | #790, PR: remove the black-screen loader on the way into a console page                                                        | Dropped. The sentences after it give the reason.                                                                                |
| `.agents/skills/dev/SKILL.md:67`              | #1112, PR: move the docs to fumadocs-mdx 16                                                                                    | Dropped. The line names the move.                                                                                               |
| `.agents/skills/sync-shadcn/SKILL.md:26`      | #796, PR: sync the shadcn registry and bump `@shadcn/react`                                                                    | Reworded: "as it once was for `@shadcn/react`".                                                                                 |
| `.agents/skills/sync-shadcn/SKILL.md:37`      | #566, the PR above                                                                                                             | Dropped. The line states the override.                                                                                          |

## Counted apart

These hits hold a `#` and a digit but cite nothing, so they stay as they are:

- **Colours: 398 tokens in 33 files.** Hex colours that start with a digit, such as `#000`, `#1a1a1a` and `#3b82f6`: the SVGs under `web/next/public/` and `.github/assets/` and `web/next/src/app/icon.svg`, `shadcn.css`, `cli.tape`, the Scalar theme in `api/hono/src/lib/api-reference.ts`, the OG image, `build-sizes.ts`, the marketing page's code theme and `background-gradient.tsx`, the Shiki colours in `source.config.test.ts`, and one `bg-[#111]` in `theming.mdx`. One sits in a comment, `#6a737d` in the marketing page, and reads as no citation since a letter follows its first digit.
- **HTML entities: 4.** `&#10;` and `&#32;` in `shadcn-conform.test.ts`, and `&#42;` twice in `llms.test.ts`.
- **Commit-message fixtures: 2.** `Closes #12` in `.tests/packages/scripts/src/commit-msg.cases.ts`, a footer the commit-message check must read.

## The check

`packages/scripts/src/check-citations.ts` runs in `bun run lint`. It reads the comments of every tracked CSS, JS, JSON, JSONC, MJS, TS and TSX file, the `#` comments of every YAML, shell, TOML, Dockerfile, ignore file and `.env.example`, and the prose of every Markdown and MDX file outside its code blocks and code spans, and names each `#N` and `owner/repo#N` it finds. `.github/notes/` and the changelog keep theirs. A colour or a fixture sits in code or in a string, which the check never reads, so today's tree passes with no exception list; an HTML entity and a link anchor such as `#2-run` are not read as citations. `.tests/packages/scripts/src/check-citations.test.ts` commits a citation and sees the check fail, and holds today's tree to zero.
