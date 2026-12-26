export type Pkg = {
  name?: string
  version?: string
  scripts?: Record<string, unknown>
  dependencies?: Record<string, unknown>
  devDependencies?: Record<string, unknown>
  overrides?: Record<string, unknown>
  patchedDependencies?: Record<string, string>
  catalog?: Record<string, unknown>
  [key: string]: unknown
}

// package.json author fields the starter carries that a fork does not inherit (convert.ts rebrand deletes these).
export const AUTHOR_FIELDS = ["author", "bugs", "funding", "homepage", "license", "repository"]

const IDENTITY_FIELDS = ["name", "version", ...AUTHOR_FIELDS]

export const merge = (first: unknown, second: unknown): Record<string, unknown> | undefined => {
  const both = { ...(first as Record<string, unknown>), ...(second as Record<string, unknown>) }
  return Object.keys(both).length > 0 ? both : undefined
}

export const unionArrays = (fork: unknown, starter: unknown): string[] | undefined => {
  const f = Array.isArray(fork) ? (fork as string[]) : []
  const s = Array.isArray(starter) ? (starter as string[]) : []
  return f.length || s.length ? [...new Set([...s, ...f])] : undefined
}

const MERGE_FIELDS = [
  "catalog",
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "overrides",
  "peerDependencies",
  "resolutions",
  "scripts",
]

// Starter-base merge: shared map fields take the starter's latest so a re-baseline updates tooling; workspaces union so a fork's area is never dropped; the fork keeps its extra keys and (root) identity. Dropped deps aren't auto-removed; review the diff.
export const mergePkg = (fork: Pkg, starter: Pkg, isRoot: boolean): Pkg => {
  const next: Pkg = { ...starter }
  for (const key of Object.keys(fork)) if (!(key in starter)) next[key] = fork[key]
  for (const field of MERGE_FIELDS) {
    const merged = merge(fork[field], starter[field])
    if (merged) next[field] = merged
  }
  const workspaces = unionArrays(fork.workspaces, starter.workspaces)
  if (workspaces) next.workspaces = workspaces
  if (isRoot) {
    for (const field of IDENTITY_FIELDS) {
      if (field in fork) next[field] = fork[field]
      else delete next[field]
    }
  }
  return next
}

// WHY: a patch is the fork's own work, so its line wins, and bun install stops at a line whose patch file is gone
export const mergePatches = (fork: Pkg, starter: Pkg, hasFile: (path: string) => boolean) => {
  const entries = (pkg: Pkg) => Object.entries(pkg.patchedDependencies ?? {})
  const present = (pkg: Pkg) => Object.fromEntries(entries(pkg).filter(([, path]) => hasFile(path)))
  const own = present(fork)
  const theirs = present(starter)
  const missing = [...entries(starter), ...entries(fork)].filter(([, path]) => !hasFile(path))
  return {
    kept: Object.entries(own)
      .filter(([key, path]) => theirs[key] && theirs[key] !== path)
      .map(([key, path]) => `${key}: ${path}, not ${theirs[key]}`),
    left: [...new Set(missing.map(([key, path]) => `${key}: ${path}`))],
    lines: merge(theirs, own),
  }
}
