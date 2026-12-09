import { describe, expect, test } from "bun:test"

import { join } from "pathe"

const FILE = join(import.meta.dir, "../../../.github/workflows/auto-review-label.yml")
const HEAD = "69a6a4c0123456789abcdef0123456789abcdef0"

type Step = { run?: string; uses?: string; with?: { script?: string } }
type Workflow = {
  jobs: Record<string, { steps: Step[] }>
  on: Record<string, { types?: string[] }>
  permissions: Record<string, string>
}
type Comment = { body: string; user: { login: string } }

const read = async () => Bun.YAML.parse(await Bun.file(FILE).text()) as Workflow

// Runs the workflow's own script against a PR holding these labels and comments, and returns the labels it removed.
const run = async (labels: string[], comments: Comment[], status?: number) => {
  const { jobs } = await read()
  const script = Object.values(jobs).flatMap((job) => job.steps)[0]?.with?.script ?? ""
  const removed: string[] = []
  const github = {
    paginate: async (list: () => Promise<{ data: Comment[] }>) => (await list()).data,
    rest: {
      issues: {
        listComments: async () => ({ data: comments }),
        listLabelsOnIssue: async () => ({ data: labels.map((name) => ({ name })) }),
        removeLabel: async ({ name }: { name: string }) => {
          if (status) throw Object.assign(new Error("refused"), { status })
          removed.push(name)
        },
      },
    },
  }
  const context = {
    payload: { pull_request: { head: { sha: HEAD }, number: 7 } },
    repo: { owner: "acme", repo: "app" },
  }
  const AsyncFunction = (async () => {}).constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>
  await new AsyncFunction("github", "context", script)(github, context)
  return removed
}

const verdict = (at: string, login = "acme") => ({
  body: `## ReviewBot · round 2: 5/5 at ${at} · 0 blocking, 0 should-fix, 1 nits\n\nbody`,
  user: { login },
})

describe("auto-review-label", () => {
  test("a push removes every Review score label, at any score, and no other label", async () => {
    const labels = ["@workflows", "Review • 5/5", "Review • 4/5", "Review • 2/5"]
    expect(await run(labels, [verdict("1111111")])).toEqual([
      "Review • 5/5",
      "Review • 4/5",
      "Review • 2/5",
    ])
  })

  test("a verdict whose first line names the new head keeps the label, at 7 characters or the whole sha", async () => {
    expect(await run(["Review • 5/5"], [verdict(HEAD.slice(0, 7))])).toEqual([])
    expect(await run(["Review • 5/5"], [verdict(HEAD.toUpperCase())])).toEqual([])
  })

  test("a verdict naming the head counts only from the repo's owner and only on its first line", async () => {
    expect(await run(["Review • 5/5"], [verdict(HEAD.slice(0, 7), "someone")])).toEqual([
      "Review • 5/5",
    ])
    const quoted = { body: `> earlier\n${verdict(HEAD.slice(0, 7)).body}`, user: { login: "acme" } }
    expect(await run(["Review • 5/5"], [quoted])).toEqual(["Review • 5/5"])
  })

  test("a fork PR's read-only token leaves its labels and the run green, and any other refusal fails it", async () => {
    expect(await run(["Review • 5/5"], [], 403)).toEqual([])
    expect(await run(["Review • 5/5"], [], 404)).toEqual([])
    await expect(run(["Review • 5/5"], [], 500)).rejects.toThrow("refused")
  })

  test("runs on every push to a PR, with no PR code checked out or run", async () => {
    const { jobs, on, permissions } = await read()
    expect(on).toEqual({ pull_request: { types: ["synchronize"] } })
    expect(permissions).toEqual({ "pull-requests": "write" })
    const steps = Object.values(jobs).flatMap((job) => job.steps)
    expect(steps.map((step) => step.uses?.split("@")[0])).toEqual(["actions/github-script"])
    expect(steps.some((step) => step.run !== undefined)).toBe(false)
  })
})
