# Standardize and pin the release-workflow tooling

- Status: backlog
- Links: PR #683 (JSON tool standardized on `json`, since replaced)

The release workflows (`auto-release.yml`, `cli-release.yml`) read JSON with `jq` and edit `package.json` with `bun pm pkg`, both already on the runner, so `bunx json` and its download at publish time are gone. The consistency threads that remain, deferred:

- **Pin `semver`.** `cli-release.yml` runs `bunx semver`, which no `package.json` names, so the publish job downloads its latest version from npm. Pin it to an explicit version for supply-chain safety and reproducible releases. `changelogen` runs from the lockfile, since the step installs first.
- **Unify JSON reads.** `auto-release.yml` reads `AUTO_VERSION` and `NEW_VERSION` with `bun -e 'JSON.parse(...)'`, and every other read is `jq`. Both work; `jq` is the smaller one.
- **Pass version strings through env.** `auto-release.yml` interpolates `$TARGET_VERSION` (from `release-version.ts`, which reads canary's `package.json` and the repo's own `v*` tags) and `$AUTO_VERSION` (changelogen's own bump) into a `sed` body. Both come from reviewed commits and write-access actors, so nothing untrusted reaches it today; validate them against a semver pattern first, so the step never depends on that staying true (deepsec audit 2026-09-06, item 10).
