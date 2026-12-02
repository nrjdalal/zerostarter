# Standardize and pin the release-workflow tooling

- Status: backlog
- Links: PR #683 (JSON tool standardized on `json`)

The release workflows (`auto-release.yml`, `cli-release.yml`) shell out to several bunx tools. JSON edits are now standardized on `bunx json -I` (cli-release's alone, since auto-release no longer edits JSON) (fx dropped: smaller, zero-dep, native in-place, already the incumbent; the runtime gap is negligible at release cadence). The consistency threads that remain, deferred:

- **Pin the bunx tools.** `bunx changelogen`, `bunx json`, `bunx semver` are all unpinned (`@latest`). Pin them to explicit versions for supply-chain safety and reproducible releases (see the pin-package-versions convention).
- **Unify JSON reads.** Field reads are split between `jq` (auto-release's version and auto-canary-into-main's decision) and `bunx json` (cli-release's package name and the npm dist-tags). Both work; pick one for consistency. Bun-native is faster and dependency-free for reads, so leaning that way, with `bunx json -I` kept for the in-place edits.
- **Pass version strings through env.** `cli-release.yml` interpolates `$RELEASE_VERSION` (from the latest `v*` tag, or `release-version.ts` on a `canary` push) into an inline `bunx json -e "..."` body. It comes from reviewed commits and write-access actors, so nothing untrusted reaches it today; hand them over as `process.env` reads and validate against a semver pattern first, so the step never depends on that staying true (deepsec audit 2026-09-06, item 10).
