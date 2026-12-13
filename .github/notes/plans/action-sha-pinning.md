# Actions on mutable major tags in token-bearing workflows

- Status: decided; the two privileged workflows are pinned to commit SHAs, and the other workflows keep major tags on purpose
- Links: deepsec audit 2026-09-06 (item 11), PR #819

## The concern

`auto-labeler.yml` (`pull_request` with `issues: write` and `pull-requests: write`) and `cli-release.yml` (the npm publish, whose `id-token: write` is the publish credential) referenced `actions/checkout@v7`, `actions/github-script@v9`, `actions/setup-node@v7` and `oven-sh/setup-bun@v2` by mutable major tag. A repointed tag would run in those privileged contexts.

## Decision

Pin only the two privileged workflows. Every action in `auto-labeler.yml` and `cli-release.yml` names its full commit SHA with the version as a trailing comment (`uses: actions/checkout@<sha> # v7.0.1`), and Dependabot for the `github-actions` ecosystem (`.github/dependabot.yml`) opens a pull request when one moves.

The other workflows (`auto-canary-into-main.yml`, `auto-check-build.yml`, `auto-release.yml`) keep major tags on purpose: official actions on major tags is the repo's convention and most of the ecosystem's, it keeps each `uses:` line readable, and the pins cover the two workflows the audit named, the one that labels every pull request with a write token and the one that holds the npm publish credential. An audit that raises major tags in the other workflows is answered by this note.

## Context

GitHub's hardening guide recommends full commit SHAs with Dependabot for Actions keeping them fresh; the cost is a Dependabot pull request per action release and a less readable `uses:` line, which the split above pays only where the token is. The [tooling plan](workflow-tooling-consistency.md) tracks pinning the bunx tools these same workflows shell out to.
