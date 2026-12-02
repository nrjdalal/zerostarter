---
name: release
description: Cut a production release by promoting canary to main. Use when asked to cut, ship, or publish a release, tag a version, or push canary to production.
source: local
---

# Release

Releases ship by promoting `canary` to `main`. The release number and its changelog section are decided before the merge by `.github/workflows/auto-canary-into-main.yml`; everything after it (tag, GitHub release, build graph, `canary` levelled with `main`) is automated by `.github/workflows/auto-release.yml`, and `.github/workflows/cli-release.yml` publishes the CLI, from the tag once the release is cut and as a `canary` prerelease on pushes before it; cutting a release is one deliberate merge, because `main` deploys to production.

## How it works

- Work reaches `canary` through squash-merged PRs (`canary` is the default branch).
- Every push to `canary` runs `auto-canary-into-main.yml`, which opens (or reuses) a **draft** PR `canary -> main` titled `ci(release): 🚀 merge canary into main`, and then moves the root `package.json` version forward to what the window has earned so far (`bun run release:version --write`: changelogen's bump applied to the last tag's version, kept if the tree is already ahead) and redrafts that version's `CHANGELOG.md` section from the window (`changelogen` from the last `v*` tag; a leading section whose version has no tag is the previous draft and is replaced). It commits `ci(changelog): update changelog and bump version` when the section changes, `ci(version): bump to vX.Y.Z` when only the version moves, and nothing when neither does. It skips when `main` is missing or `canary` is not ahead of it.
- Merging that PR into `main` with a **merge commit** fires `auto-release.yml` (trigger: a PR into `main` whose head branch is `canary`, merged). It then:
  - tags `vX.Y.Z` at the PR's head, the last `canary` commit the merge took, when that head carries the version's changelog section and the tag is new,
  - levels `canary` with `main`: a fast-forward, or a merge of `main` when `canary` moved after the merge,
  - regenerates `.github/assets/graph-build.svg` and `web/next/public/marketing/graph-build.svg` from one render of a fresh production build, committed onto `canary` as `ci(changelog): refresh the build graph for vX.Y.Z`,
  - pushes `canary` and the tag atomically,
  - publishes a GitHub release whose notes mirror the changelog section.

The version and the notes are both in the tree before the merge, so `main` and production carry the released number and its changelog section on the merge itself; only the build graph reaches `main` one release later.

## Versioning

- **Default:** the bump `changelogen` computes from the window's commits, applied to the last tag's version: at 0.x a feature is a patch (`0.1.7 -> 0.1.8`) and a breaking commit a minor; past 1.0 the usual semver. The draft-PR workflow writes it into `package.json` on every human push to `canary` (`ci(version): bump to vX.Y.Z`), so previews show the upcoming number and production shows it on the release merge. A missing tag counts as `v0.0.0`, which is a fresh fork's first window.
- **To ship a chosen version** (for example a minor `0.2.0`): hand-set `version` in the root `package.json` on `canary` before cutting the release. It stays as long as it is ahead of what the window earns; a breaking window lifts a smaller pin to the minor it earns. A tree below the last tag stops both workflows loudly (`package.json is at X, below the last release vY`), and a version equal to the last tag is treated as untouched.
- The changelog drops `ci`-type commits (`changelog.config.json`). A window gets a section only once it holds at least one `- ` entry; a release merge whose head carries no section for its version tags and publishes nothing (`The ship's head carries no changelog section for vX.Y.Z`) and still levels `canary`.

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
gh pr list --head canary --base main --state open
```

If it is missing (canary just became ahead, or the workflow has not run yet), trigger it and re-list:

```bash
gh workflow run auto-canary-into-main.yml --ref canary
```

### 4. Merge to production

Mark it ready, let its build run, and merge with a **merge commit** (never squash). This is the production action; do it only on the user's explicit go-ahead.

```bash
gh pr ready <n>
# the head was pushed by the workflow, so GitHub holds that commit's build for approval instead of running it
RUN=$(gh run list --branch canary --workflow auto-check-build.yml --json databaseId,conclusion,headSha \
  --jq "[.[] | select(.headSha == \"$(gh pr view <n> --json headRefOid --jq .headRefOid)\")][0] | select(.conclusion == \"action_required\") | .databaseId")
[ -n "$RUN" ] && gh api -X POST "repos/{owner}/{repo}/actions/runs/$RUN/approve" && gh run watch "$RUN" --exit-status
gh pr review <n> --approve
gh pr merge <n> --merge
```

When the release PR's head is a commit the workflow pushed, the `ci(changelog)` or `ci(version)` commit, its `pull_request` build lands as `action_required` and never runs on its own, and without it the PR merges with no build check at all. Approving the run starts it. When the last push was a human merge that moved neither the version nor the changelog, the head is that merge, the build runs by itself, and the lookup above finds nothing to approve. Wait for it to pass before merging: the merge state reads `CLEAN` once it does. If `canary` moves while the release PR is open, the new head brings a new held run and a stale approval, so approve both again.

### 5. Verify

```bash
gh run list --workflow=auto-release.yml -L 1     # wait for success
gh release list -L 1                             # new vX.Y.Z, marked Latest
```

`canary` then holds `main` plus the build-graph commit, so the compare page shows `main` 0 commits ahead; pull `canary` to pick it up. Production deploys from `main`. Done when the `vX.Y.Z` tag exists, the GitHub release is published as latest, and production serves the new build.

## Notes

- **Merge method is load-bearing.** `canary` PRs squash; the `canary -> main` release PR merges with a **merge commit** so `main` keeps shared history with `canary` and future release diffs stay clean. The `main` ruleset enforces this.
- **The version bump is a token push.** The draft-PR workflow pushes `ci(version)` with the workflow token, which starts no further workflows: no loop, and the bump commit carries no checks of its own until the next human merge. `main`'s ruleset asks for a review, not status checks, so a window with a single PR still releases; a fork that requires status checks on `main` sees its release PR wait for one more merge.
- **The CLI publishes through npm Trusted Publishing.** npm trusts `cli-release.yml` in this repo through `id-token: write` (OIDC); there is no `NPM_TOKEN` secret, so never add one back. When a release's publish leg fails, `gh workflow run cli-release.yml --ref canary` publishes the latest tag's version; a re-run of the failed run replays the workflow file it started with.
- **Never tag or push a release by hand.** `auto-release` owns tagging and the atomic branch + tag push; a hand-cut tag collides and fails the next run.
- **The changelog commit lands on `canary` directly, not through a PR** (it is mechanical, generated from already-reviewed PR titles), and reaches `main` inside the release PR. Pull `canary` after a release.
- **Backfill is automatic.** If a prior run pushed the commit and tag but died before publishing, the next run recreates the missing GitHub release instead of double-bumping.
- **A window of only `chore(deps)` commits cannot release.** changelogen hardcodes dropping non-breaking `chore(deps)` from the changelog (beyond what `changelog.config.json` can override), so the window gets no section and the release merge publishes nothing. Title dependency refreshes `build(deps)` (the `gh-commit` skill carries the rule), or land a releasable commit in the same window and re-run.
