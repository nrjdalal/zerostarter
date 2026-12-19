# Actions on mutable major tags in token-bearing workflows

- Status: shipped in PR #1165; every workflow is locked through GitHub's workflow lockfile, `.github/workflows/actions.lock`, and each `uses:` line keeps its major tag
- Links: deepsec audit 2026-09-06 (item 11), PR #819

## The concern

`auto-labeler.yml` (`pull_request` with `issues: write` and `pull-requests: write`) and `cli-release.yml` (the npm publish, whose `id-token: write` is the publish credential) referenced `actions/checkout@v7`, `actions/github-script@v9`, `actions/setup-node@v7` and `oven-sh/setup-bun@v2` by mutable major tag. A repointed tag would run in those privileged contexts.

## Decision

Lock all five workflows with GitHub's workflow lockfile. `gh actions-lock --no-narrow` (the `github/gh-actions-lock` extension) writes `.github/workflows/actions.lock`, which records each action's commit once, with its repository's numeric owner and repo IDs. The runner runs the locked commit and checks the repository's identity at job start, so a tag moved forward runs the locked commit until the lockfile moves, while a tag repointed off the locked commit's history, or a repository deleted and recreated under the same name, fails the job.

The `uses:` lines keep canary's major tags (`--no-narrow` stops the tool narrowing `@v7` to a full semver tag), so they read the same in every workflow and nothing is pinned twice. A version move is `gh actions-lock --relock --no-narrow`, then a review of each changed `commit`, as the `sync-deps` skill says. An action added to a locked workflow fails its job until `gh actions-lock` runs again.

An earlier head of PR #1165 pinned the two privileged workflows to full commit SHAs (`uses: actions/checkout@<sha> # v7.0.1`): 12 SHA lines, written again on every move. GitHub's secure-use guide calls the lockfile the strongest protection available and says it supersedes SHA pinning, and it covers the other three workflows at no readability cost, so the SHA pins were replaced.

## Context

The lockfile went GA on Free plans on 2026-10-28. GitHub Enterprise Server has no lockfile support; a fork on it falls back to the major tags, as before this change. Deleting `actions.lock` undoes it. The [tooling plan](workflow-tooling-consistency.md) tracks pinning the bunx tools these same workflows shell out to.
