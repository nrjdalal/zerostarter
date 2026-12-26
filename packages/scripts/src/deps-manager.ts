import { normalize } from "pathe"

type DepSection = "dependencies" | "devDependencies" | "peerDependencies" | "optionalDependencies"

const DEP_SECTIONS: DepSection[] = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
]

type JSONPrimitive = null | boolean | number | string
type JSONValue = JSONPrimitive | JSONValue[] | { [key: string]: JSONValue }

export type PackageJson = {
  catalog?: Record<string, JSONValue>
  catalogs?: Record<string, Record<string, JSONValue>>
  workspaces?: string[]
} & Partial<Record<DepSection, Record<string, string>>>

const isPlainObject = (v: unknown): v is Record<string, JSONValue> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

const isLocalProtocol = (v: string) =>
  v.startsWith("workspace:") ||
  v.startsWith("file:") ||
  v.startsWith("link:") ||
  v.startsWith("portal:")

const PLAIN_VERSION = /^\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

// resolved by something other than a plain semver range: workspace:/npm:/git+ssh:, urls, github owner/repo
const isNonRangeSpec = (v: string) => v.includes(":") || v.includes("/")

export const toCaretRange = (spec: string) => {
  const bare = spec.replace(/^~/, "")
  return PLAIN_VERSION.test(bare) ? `^${bare}` : null
}

const eachCatalog = (pkg: PackageJson) =>
  [pkg.catalog, ...Object.values(pkg.catalogs ?? {})].filter(isPlainObject)

type RangeRewrite = { name: string; from: string; to: string }

export const normalizeCatalogRanges = (pkg: PackageJson) => {
  const rewritten: RangeRewrite[] = []
  const manual: { name: string; spec: string }[] = []

  for (const catalog of eachCatalog(pkg)) {
    for (const [name, spec] of Object.entries(catalog)) {
      if (typeof spec !== "string") continue
      if (spec.startsWith("^") || isNonRangeSpec(spec)) continue

      const caret = toCaretRange(spec)
      if (caret) {
        catalog[name] = caret
        rewritten.push({ name, from: spec, to: caret })
      } else {
        manual.push({ name, spec })
      }
    }
  }

  rewritten.sort((a, b) => a.name.localeCompare(b.name))
  manual.sort((a, b) => a.name.localeCompare(b.name))

  return { manual, rewritten }
}

export const sortObjectDeep = <T extends JSONValue>(value: T): T => {
  if (Array.isArray(value)) return value.map(sortObjectDeep) as T
  if (isPlainObject(value)) {
    const out: Record<string, JSONValue> = {}
    for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
      out[key] = sortObjectDeep(value[key])
    }
    return out as T
  }
  return value
}

const writeJsonFileIfChanged = async (path: string, nextValue: unknown, prevRaw: string) => {
  const nextRaw = JSON.stringify(nextValue, null, 2) + "\n"
  if (nextRaw !== prevRaw) await Bun.write(path, nextRaw)
}

const collectCatalogKeys = (pkg: PackageJson) => new Set(eachCatalog(pkg).flatMap(Object.keys))

const scanUsedDeps = async (pkgPaths: string[]) => {
  const usedVersions = new Map<string, Set<string>>()

  for (const relPath of pkgPaths) {
    let pkg: PackageJson
    try {
      pkg = await Bun.file(relPath).json()
    } catch {
      continue
    }

    for (const section of DEP_SECTIONS) {
      const deps = pkg[section]
      if (!deps || !isPlainObject(deps)) continue

      for (const [name, version] of Object.entries(deps)) {
        let versions = usedVersions.get(name)
        if (!versions) usedVersions.set(name, (versions = new Set()))
        versions.add(version)
      }
    }
  }

  return usedVersions
}

export const pickSafeMoves = (catalogKeys: Set<string>, usedVersions: Map<string, Set<string>>) => {
  const safeToMove: Map<string, string> = new Map()
  const unsafeMissing: string[] = []

  for (const [name, versionsSet] of usedVersions.entries()) {
    if (catalogKeys.has(name)) continue

    const nonLocal = [...versionsSet].filter((v) => !isLocalProtocol(v))

    if (nonLocal.length === 0) continue
    if (nonLocal.length === 1) {
      safeToMove.set(name, nonLocal[0])
    } else {
      unsafeMissing.push(name)
    }
  }

  return { safeToMove, unsafeMissing }
}

// The root manifest and each workspace's, the ones a `catalog:` spec resolves in, read from the root's `workspaces` as sync-config.ts reads them, with forward slashes, since Windows hands scan results back with backslashes.
export const manifestPaths = async (rootPkg: PackageJson, cwd = ".") => {
  const paths = ["package.json"]
  for (const pattern of rootPkg.workspaces ?? []) {
    for await (const file of new Bun.Glob(`${pattern}/package.json`).scan({ cwd })) {
      paths.push(normalize(file))
    }
  }
  return paths.sort()
}

const report = (title: string, lines: string[]) => {
  if (lines.length)
    console.log([`[INFO] ${title}`, ...lines.map((line) => `- ${line}`), ""].join("\n"))
}

const main = async () => {
  const rootPkgPath = "package.json"

  const rootRaw = await Bun.file(rootPkgPath).text()
  const rootPkg = JSON.parse(rootRaw) as PackageJson

  const catalogKeys = collectCatalogKeys(rootPkg)

  const pkgPaths = await manifestPaths(rootPkg)
  const usedVersions = await scanUsedDeps(pkgPaths)

  const { safeToMove, unsafeMissing } = pickSafeMoves(catalogKeys, usedVersions)

  if (safeToMove.size > 0) {
    const rootCatalog = (rootPkg.catalog ??= {})
    for (const [name, version] of safeToMove.entries()) rootCatalog[name] = version
  }
  if (isPlainObject(rootPkg.catalog)) rootPkg.catalog = sortObjectDeep(rootPkg.catalog)
  if (isPlainObject(rootPkg.catalogs)) rootPkg.catalogs = sortObjectDeep(rootPkg.catalogs)

  // after the auto-move, so a spec carried in from a workspace dep is normalized in the same run
  const { rewritten, manual: manualRanges } = normalizeCatalogRanges(rootPkg)
  await writeJsonFileIfChanged(rootPkgPath, rootPkg, rootRaw)

  for (const relPath of pkgPaths) {
    let raw: string
    let pkg: PackageJson

    try {
      raw = await Bun.file(relPath).text()
      pkg = JSON.parse(raw) as PackageJson
    } catch {
      continue
    }

    let mutated = false
    for (const section of DEP_SECTIONS) {
      const deps = pkg[section]
      if (!deps || !isPlainObject(deps)) continue

      for (const [name, version] of Object.entries(deps)) {
        if (isLocalProtocol(version)) continue
        if (!catalogKeys.has(name) && !safeToMove.has(name)) continue
        if (version !== "catalog:") {
          deps[name] = "catalog:"
          mutated = true
        }
      }

      if (mutated) {
        pkg[section] = sortObjectDeep(deps) as Record<string, string>
      }
    }

    if (mutated) {
      await writeJsonFileIfChanged(relPath, pkg, raw)
    }
  }

  const unusedCatalog = [...catalogKeys]
    .filter((k) => !usedVersions.has(k))
    .sort((a, b) => a.localeCompare(b))

  const missingInCatalog = unsafeMissing.sort((a, b) => a.localeCompare(b))

  report(
    "Normalized catalog ranges to caret:",
    rewritten.map(({ name, from, to }) => `${name}: ${from} -> ${to}`),
  )
  report(
    "Catalog ranges that are not caret and cannot be converted safely:",
    manualRanges.map(({ name, spec }) => `${name}@${spec}`),
  )
  report(
    "Auto-moved deps to catalog:",
    [...safeToMove]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, version]) => `${name}@${version}`),
  )
  report("Unused deps in catalog:", unusedCatalog)
  report("Not safe to auto-move. Please move manually:", missingInCatalog)
}

// Runs on postinstall; a test imports the helpers above without rewriting the repo's manifests.
if (import.meta.main) await main()
