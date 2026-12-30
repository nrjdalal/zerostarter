---
name: release
description: Cut a production release by promoting canary to main. Use when asked to cut, ship, or publish a release, tag a version, or push canary to production.
source: local
---

# Release

Releases ship by promoting `canary` to `main`. The release number is decided before the merge by `.github/workflows/auto-canary-into-main.yml`; everything after it (changelog, tag, GitHub release) is automated by `.github/workflows/auto-release.yml`, and `.github/workflows/cli-release.yml` publishes the CLI once its test matrix and `cli-check.yml` pass, from the tag once the release is cut (where a green push run of the tag's commit stands in for the matrix) and as a `canary` prerelease on pushes before it; cutting a release is one deliberate merge, because `main` deploys to production.

## How it works

- Work reaches `canary` through squash-merged PRs (`canary` is the default branch).
- Every push to `canary` runs `auto-canary-into-main.yml`, which opens (or reuses) a **draft** PR `canary -> main` titled `ci(release): 🚀 merge canary into main`, and then moves the root `package.json` version forward to what the window has earned so far (`bun run release:version --write`: changelogen's bump applied to the last tag's version, kept if the tree is already ahead), committing `ci(version): bump to vX.Y.Z` when it moves. It skips when `main` is missing or `canary` is not ahead of it.
- Merging that PR into `main` with a **merge commit** fires `auto-release.yml` (trigger: a PR into `main` from this repo's own `canary`, merged). It then, working on `canary`:
  - takes the version from the tree (`bun run release:version` prints the decision: the larger of the tree and what the window earned from the last tag) and runs `changelogen` from the last `v*` tag for the changelog section,
  - regenerates `.github/assets/graph-build.svg` and `web/next/public/marketing/graph-build.svg` from one render of a fresh production build,
  - commits `ci(changelog): update changelog and bump version` directly to `canary`,
  - tags `vX.Y.Z` at the merge boundary and pushes branch + tag atomically,
  - publishes a GitHub release whose notes mirror the changelog section.

The notes are derived after the merge; the version is already in the tree, so `main` and production carry the released number on the merge itself.

## Versioning

- **Default:** the bump `changelogen` computes from the window's commits, applied to the last tag's version: at 0.x a feature is a patch (`0.1.7 -> 0.1.8`) and a breaking commit a minor; past 1.0 the usual semver. The draft-PR workflow writes it into `package.json` on every human push to `canary` (`ci(version): bump to vX.Y.Z`), so previews show the upcoming number and production shows it on the release merge. A missing tag counts as `v0.0.0`, which is a fresh fork's first window.
- **To ship a chosen version** (for example a minor `0.2.0`): hand-set `version` in the root `package.json` on `canary` before cutting the release. It stays as long as it is ahead of what the window earns; a breaking window lifts a smaller pin to the minor it earns. A tree below the last tag stops both workflows loudly (`package.json is at X, below the last release vY`), and a version equal to the last tag is treated as untouched.
- The changelog drops `ci`-type commits (`changelog.config.json`), and a commit together with its revert when both land in the window (`packages/scripts/src/changelog-manager.ts` pairs them); a revert of a commit an earlier release shipped stays listed. A release needs at least one commit that is neither `ci(changelog)` nor `ci(version)` and at least one `- ` entry in the new section, or `auto-release` no-ops (`No releasable changelog content`).

## Cutting a release

### 1. Confirm the content is on `canary`

Every PR meant for this release is squash-merged into `canary`. Check nothing that should ship is still open:

```bash
gh pr list --base canary --state open
```

### 2. (Optional) Pin the version

For anything bigger than the window earns, set `version` in the root `package.json` on `canary` first, via a normal PR, ahead of the last `v*` tag. Otherwise skip this: the tree already holds the number the window has earned.

### 3. Find the release PR

```bash
gh api 'repos/{owner}/{repo}/pulls?state=open&base=main&head={owner}:canary' --jq '.[] | "#\(.number) \(.title)"'
```

If it is missing (canary just became ahead, or the workflow has not run yet), trigger it and re-list:

```bash
gh workflow run auto-canary-into-main.yml --ref canary
```

### 4. Merge to production

In the canonical starter, first read the newest `Release Package` push run on `canary`, job by job, since the checks of a pull request into `canary` run on Ubuntu and Windows, never on macOS, and Windows runs on no pull request into `main`:

```bash
RUN=$(gh run list --workflow cli-release.yml --branch canary --event push -L 1 --json databaseId --jq '.[0].databaseId')
gh run view "$RUN" --json headSha,jobs,status --jq '"\(.headSha) \(.status)", (.jobs[] | "\(.name): \(.status) \(.conclusion), \(.steps | length) steps")'
```

A red or cancelled job, or one that has not finished, stops the ship. A macOS job that never got a machine does not: it has 0 steps, and it still waits, or GitHub cancelled it after 15 minutes in the queue. The publish run tests macOS again before npm.

The commit it prints can be older than `canary`: only a push that changes `packages/cli`, `packages/scripts` or `.tests` starts this run, and the version bump starts none. It is the right run when `git diff --name-only <commit> origin/canary -- packages/cli packages/scripts .tests` prints nothing after a fetch. When it prints a file, a newer push has a run of its own: wait for that run, and read it in its place.

Mark the release pull request ready, let its build run, and merge with a **merge commit** (never squash). This is the production action; do it only on the user's explicit go-ahead.

```bash
gh pr ready <n>
# the head was pushed by the workflow, so GitHub holds that commit's build for approval instead of running it
RUNS=$(gh run list --commit "$(gh pr view <n> --json headRefOid --jq .headRefOid)" --status action_required --json databaseId --jq '.[].databaseId')
for RUN in $RUNS; do gh api -X POST "repos/{owner}/{repo}/actions/runs/$RUN/approve"; done
for RUN in $RUNS; do gh run watch "$RUN" --exit-status; done
gh pr review <n> --approve
gh pr merge <n> --merge
```

When the release PR's head is a commit the workflow pushed, the `ci(version)` bump or the changelog commit, its `pull_request` build lands as `action_required` and never runs on its own, and without it the PR merges with no build check at all. Approving the run starts it. When the last push was a human merge that moved no version, the head is that merge, its push to `canary` runs every check by itself, the PR's own runs of them skip and `auto-clean-skipped.yml` deletes them, and the lookup above finds nothing to approve: `gh run list --commit <head> --event push` lists the runs to wait for. The merge that opened the PR has both: its push runs every check, and the PR's first runs are held too, since the workflow opened it, so the lookup finds them. The build, `auto-test-result` (`auto-test.yml`) and `auto-e2e-result` (`auto-e2e.yml`) each hold their own run, and so does `cli-check` (`cli-check.yml`) in the canonical starter, so the loop approves every held run at the head. Wait for every one to pass before merging: the merge state reads `CLEAN` once they do. If `canary` moves while the release PR is open, the new head brings a new held run and a stale approval, so run the step again.

### 5. Verify

```bash
gh run list --workflow=auto-release.yml -L 1     # wait for success
gh release list -L 1                             # new vX.Y.Z, marked Latest
```

The `ci(changelog): ...` commit and the new tag land on `canary`, so pull `canary` to pick them up. Production deploys from `main`. Done when the `vX.Y.Z` tag exists, the GitHub release is published as latest, and production serves the new build.

## Notes

- **Merge method is load-bearing.** `canary` PRs squash; the `canary -> main` release PR merges with a **merge commit** so `main` keeps shared history with `canary` and future release diffs stay clean. The `main` ruleset enforces this.
- **The version bump is a token push.** The draft-PR workflow pushes `ci(version)` with the workflow token, which starts no further workflows: no loop, and the bump commit carries no checks of its own until the next human merge. `main`'s ruleset asks for a review, not status checks, so a window with a single PR still releases; a fork that requires status checks on `main` sees its release PR wait for one more merge.
- **The CLI publishes through npm Trusted Publishing.** npm trusts `cli-release.yml` in this repo through `id-token: write` (OIDC); there is no `NPM_TOKEN` secret, so never add one back. When a release's publish leg fails, `gh workflow run cli-release.yml --ref canary` publishes the latest tag's version; a re-run of the failed run replays the workflow file it started with.
- **Never tag or push a release by hand.** `auto-release` owns tagging and the atomic branch + tag push; a hand-cut tag collides and fails the next run.
- **The changelog commit lands on `canary` directly, not through a PR** (it is mechanical, generated from already-reviewed PR titles). Pull `canary` after a release.
- **Backfill is automatic.** If a prior run pushed the commit and tag but died before publishing, the next run recreates the missing GitHub release instead of double-bumping.
- **A window of only `chore(deps)` commits cannot release.** changelogen hardcodes dropping non-breaking `chore(deps)` from the changelog (beyond what `changelog.config.json` can override), so the new section has no entries and `auto-release` no-ops with `No releasable changelog content`. Title dependency refreshes `build(deps)` (the `gh-commit` skill carries the rule), or land a releasable commit in the same window and re-run.
