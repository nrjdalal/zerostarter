import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { dirname, join } from "pathe"

import { manifestPaths } from "../../../packages/scripts/src/deps-manager"
import { root } from "../../root"

// The labeler is inline JavaScript in a workflow, so this lifts the mapping out of the YAML and runs it against this checkout, the way the job runs it against the base branch. Anything that reshapes the script has to keep these two anchors.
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

  test("labels web/next/content apart from the app", () => {
    const labels = (files: string[]) => [
      ...new Set(files.map((f) => getLabelForFile(f, packageMap))),
    ]
    const alone = labels([
      "web/next/content/docs/manage/environment.mdx",
      "packages/scripts/src/sync.ts",
      ".tests/sync.test.ts",
    ])
    expect(alone).toContain("@web/next/content")
    expect(alone).not.toContain("@web/next")
    expect(labels(["web/next/content/package.json"])).toEqual(["@web/next/content"])
    expect(labels(["web/next/src/app/page.tsx"])).toEqual(["@web/next"])
    expect(labels(["web/next/content-x/a.ts"])).toEqual(["@web/next"])
  })

  test("keeps the fixed labels for dependency, docker and root files", () => {
    expect(getLabelForFile("bun.lock", packageMap)).toBe("@dependencies")
    expect(getLabelForFile("Dockerfile", packageMap)).toBe("@docker")
    expect(getLabelForFile("README.md", packageMap)).toBe("@misc")
  })

  test("never mints a label from a directory the base branch does not track", () => {
    // A PR's file list is its author's, and a same-repo PR's token can create labels. node_modules is on the disk of a checkout that has run an install, and still not tracked.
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

  test("creates a new label in its full path's color, else its first part's, else gray", async () => {
    const created: Record<string, string> = {}
    const github = {
      rest: {
        issues: {
          createLabel: async ({ color, name }: { color: string; name: string }) => {
            created[name] = color
          },
          getLabel: async () => {
            throw Object.assign(new Error("missing"), { status: 404 })
          },
        },
      },
    }
    const ensureLabel = new Function(
      "github",
      "owner",
      "repo",
      `${slice("const config", "const findPackages")}${slice("const ensureLabel", "const packageMap = findPackages()")}; return ensureLabel`,
    )(github, "acme", "app") as (name: string) => Promise<void>
    for (const name of ["@packages/auth", "@packages/scripts", "@web/next/content", "@zerostarter"])
      await ensureLabel(name)
    expect(created).toEqual({
      "@packages/auth": "3b82f6",
      "@packages/scripts": "6b7280",
      "@web/next/content": "6b7280",
      "@zerostarter": "6b7280",
    })
  })
})

type Step = { if?: string; name?: string; run?: string; uses?: string; with?: { script?: string } }
type Workflow = {
  jobs: Record<string, { steps: Step[] }>
  on: Record<string, { types?: string[] }>
  permissions: Record<string, string>
}

const workflow = Bun.YAML.parse(yml) as Workflow
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps)
const clearScore = steps.find((step) => step.name === "Clear review score")

const clear = async (labels: string[], status?: number) => {
  const removed: string[] = []
  const github = {
    rest: {
      issues: {
        listLabelsOnIssue: async () => ({ data: labels.map((name) => ({ name })) }),
        removeLabel: async ({ name }: { name: string }) => {
          if (status) throw Object.assign(new Error("refused"), { status })
          removed.push(name)
        },
      },
    },
  }
  const context = {
    payload: {
      pull_request: { number: 7 },
    },
    repo: { owner: "acme", repo: "app" },
  }
  const AsyncFunction = (async () => {}).constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>
  await new AsyncFunction("github", "context", clearScore?.with?.script ?? "")(github, context)
  return removed
}

describe("auto-labeler Clear review score", () => {
  test("a push removes the Review • 5/5 label alone, keeping a lower score and every other label, reading no comment", async () => {
    const labels = [
      "@workflows",
      "Review • 5/5",
      "Review • 4/5",
      "Review • 3/5",
      "Review • 2/5",
      "Review • 1/5",
      "APPROVED",
    ]
    expect(await clear(labels)).toEqual(["Review • 5/5"])
  })

  test("a fork PR's read-only token leaves its labels and the run green, and any other refusal fails it", async () => {
    expect(await clear(["Review • 5/5"], 403)).toEqual([])
    expect(await clear(["Review • 5/5"], 404)).toEqual([])
    await expect(clear(["Review • 5/5"], 500)).rejects.toThrow("refused")
  })

  test("runs on a push alone, through github-script, before the job checks anything out", () => {
    expect(workflow.on.pull_request?.types).toContain("synchronize")
    expect(workflow.permissions["pull-requests"]).toBe("write")
    expect(clearScore?.if).toBe("github.event.action == 'synchronize'")
    expect(clearScore?.uses?.split("@")[0]).toBe("actions/github-script")
    expect(clearScore?.run).toBeUndefined()
    const at = (name: string) => steps.findIndex((step) => step.name === name)
    expect(at("Clear review score")).toBeLessThan(at("Checkout"))
  })
})

const labelStep = steps.find((step) => step.name === "Add labels based on files in PR")

const runLabeler = async (files: string[], current: string[]) => {
  const removed: string[] = []
  const added: string[] = []
  const github = {
    paginate: async () => files.map((filename) => ({ filename })),
    rest: {
      issues: {
        addLabels: async ({ labels }: { labels: string[] }) => {
          added.push(...labels)
        },
        createLabel: async () => {},
        getLabel: async () => ({}),
        listLabelsOnIssue: async () => ({ data: current.map((name) => ({ name })) }),
        removeLabel: async ({ name }: { name: string }) => {
          removed.push(name)
        },
      },
      pulls: { listFiles: async () => {} },
    },
  }
  const context = { payload: { pull_request: { number: 7 } }, repo: { owner: "acme", repo: "app" } }
  const AsyncFunction = (async () => {}).constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>
  await new AsyncFunction("github", "context", "require", labelStep?.with?.script ?? "")(
    github,
    context,
    createRequire(import.meta.url),
  )
  return { added, removed }
}

describe("auto-labeler web/next labels", () => {
  const cwd = process.cwd()
  beforeAll(() => process.chdir(root))
  afterAll(() => process.chdir(cwd))

  test("a PR that changes web/next/src beside content ends with @web/next alone, and drops a stale content label", async () => {
    const { added, removed } = await runLabeler(
      ["web/next/content/docs/a.mdx", "web/next/src/app/page.tsx"],
      ["@web/next/content"],
    )
    expect(added).toEqual(["@web/next"])
    expect(removed).toEqual(["@web/next/content"])
  })

  test("a PR that changes content alone ends with @web/next/content alone, and drops a stale @web/next", async () => {
    const { added, removed } = await runLabeler(["web/next/content/docs/a.mdx"], ["@web/next"])
    expect(added).toEqual(["@web/next/content"])
    expect(removed).toEqual(["@web/next"])
  })
})
