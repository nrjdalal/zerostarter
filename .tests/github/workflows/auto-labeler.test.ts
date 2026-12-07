import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

import { manifestPaths } from "../../../packages/scripts/src/deps-manager"

// The labeler is inline JavaScript in a workflow, so this lifts the mapping out of the YAML and runs it against this checkout, the way the job runs it against the base branch. Anything that reshapes the script has to keep these two anchors.
const root = join(import.meta.dir, "../../..")
const yml = await Bun.file(join(root, ".github/workflows/auto-labeler.yml")).text()
const slice = (from: string, to: string): string => {
  const start = yml.indexOf(from)
  const end = yml.indexOf(to)
  if (start === -1 || end === -1) throw new Error(`anchor missing: ${from} .. ${to}`)
  return yml
    .slice(start, end)
    .split("\n")
    .map((line) => line.replace(/^ {12}/, ""))
    .join("\n")
}
const source =
  slice("const { execFileSync }", "const { number: prNumber }") +
  slice("const getLabelForFile", "const ensureLabel")

type Mapper = (filePath: string, packageMap: Map<string, string>) => string | null
const load = (): Mapper =>
  new Function("require", `${source}; return getLabelForFile`)(
    createRequire(import.meta.url),
  ) as Mapper

const packageMap = new Map([
  ["api/hono", "@api/hono"],
  ["packages/cli", "@zerostarter"],
  ["web/next", "@web/next"],
])

describe("auto-labeler getLabelForFile", () => {
  // git answers relative to the working directory, so the script runs from the repo root, as the job does, and the directory is put back afterwards.
  const cwd = process.cwd()
  let getLabelForFile: Mapper
  beforeAll(() => {
    process.chdir(root)
    getLabelForFile = load()
  })
  afterAll(() => {
    process.chdir(cwd)
  })

  test("labels a file by the directory the base branch tracks", () => {
    expect(getLabelForFile(".tests/packages/cli/src/convert.test.ts", packageMap)).toBe("@.tests")
    expect(getLabelForFile(".agents/skills/dev/SKILL.md", packageMap)).toBe("@.agents")
    expect(getLabelForFile("api/hono/src/index.ts", packageMap)).toBe("@api/hono")
    expect(getLabelForFile(".github/workflows/x.yml", packageMap)).toBe("@workflows")
  })

  test("keeps the fixed labels for dependency, docker and root files", () => {
    expect(getLabelForFile("bun.lock", packageMap)).toBe("@dependencies")
    expect(getLabelForFile("Dockerfile", packageMap)).toBe("@docker")
    expect(getLabelForFile("README.md", packageMap)).toBe("@misc")
  })

  test("never mints a label from a directory the base branch does not track", () => {
    // A fork's file list is the contributor's; under pull_request_target the token can create labels. node_modules is on the disk of a checkout that has run an install, and still not tracked.
    expect(getLabelForFile("zzz-spam/x.txt", packageMap)).toBe("@misc")
    expect(getLabelForFile("evil/../../x", packageMap)).toBe("@misc")
    expect(getLabelForFile("node_modules/evil/x.js", packageMap)).toBe("@misc")
  })

  test("findPackages maps a label to each folder whose package.json deps-manager reads", async () => {
    const findPackages = new Function(
      "require",
      `${slice("const { execFileSync }", "// the top-level directories")}${slice("const findPackages", "const getLabelForFile")}; return findPackages`,
    )(createRequire(import.meta.url)) as () => Map<string, string>
    const rootPkg = await Bun.file(join(root, "package.json")).json()
    const folders = (await manifestPaths(rootPkg, root)).map((file) => dirname(file)).sort()
    expect([...findPackages().keys()].sort()).toEqual(folders)
  })

  test("the stale-label sweep matches every label the mapper mints, a dotted one included", () => {
    // A label the sweep does not match stays on the PR after its files leave it.
    const labelPattern = new Function(
      `${slice("const labelPattern", "const approvalPattern")}; return labelPattern`,
    )() as RegExp
    const files = [
      ".tests/packages/cli/src/convert.test.ts",
      ".agents/skills/dev/SKILL.md",
      "api/hono/src/index.ts",
      ".github/workflows/x.yml",
      "bun.lock",
      "Dockerfile",
      "README.md",
    ]
    const labels = files.map((file) => getLabelForFile(file, packageMap) ?? "")
    expect(labels.filter((label) => !labelPattern.test(label))).toEqual([])
  })

  test("reads a glob-looking directory name as a name, not a pathspec", () => {
    // `git ls-files -- '*'` would have matched everything and minted @*.
    expect(getLabelForFile("*/x", packageMap)).toBe("@misc")
    expect(getLabelForFile("[a-z]*/x", packageMap)).toBe("@misc")
    expect(getLabelForFile("**/x", packageMap)).toBe("@misc")
  })
})
