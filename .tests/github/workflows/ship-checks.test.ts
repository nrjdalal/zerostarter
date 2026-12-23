import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { root } from "../../root"

type Workflow = { jobs: Record<string, { if?: string }> }

const REPO = "acme/app"

// WHY: a job's `if` uses only operators JavaScript reads the same way, so the test runs the workflow's own text
const runs = (condition: string | undefined, github: object, plan = "success"): boolean =>
  new Function(
    "github",
    "needs",
    "cancelled",
    `return ${condition?.replace(/^\$\{\{|\}\}$/g, "")}`,
  )(github, { plan: { result: plan } }, () => false) as boolean

const pullRequest = (
  head_ref: string,
  { action = "synchronize", actor = "someone", from = REPO } = {},
) => ({
  actor,
  event: { action, pull_request: { head: { repo: { full_name: from } } } },
  head_ref,
  repository: REPO,
})

const cases: [string, object, boolean][] = [
  ["a person's push to this repo's canary, into main", pullRequest("canary"), false],
  ["a fork's canary into main", pullRequest("canary", { from: "fork/app" }), true],
  ["another branch into main", pullRequest("hotfix"), true],
  [
    "the workflow token's push to canary, into main",
    pullRequest("canary", { actor: "github-actions[bot]" }),
    true,
  ],
  ["a person opening canary into main", pullRequest("canary", { action: "opened" }), true],
  ["a person reopening canary into main", pullRequest("canary", { action: "reopened" }), true],
  ["a push to canary", { actor: "someone", event: {}, head_ref: "", repository: REPO }, true],
]

describe.each([
  ["auto-check-build", "auto-check-build", undefined],
  ["auto-e2e", "plan", "e2e"],
  ["auto-test", "plan", "test"],
])("%s", (name, first, last) => {
  const load = async () =>
    (Bun.YAML.parse(await Bun.file(join(root, `.github/workflows/${name}.yml`)).text()) as Workflow)
      .jobs

  test.each(cases)("%s", async (_, github, expected) => {
    expect(runs((await load())[first]?.if, github)).toBe(expected)
  })

  if (last)
    test("the last job skips with the plan and still reports a plan that failed", async () => {
      const condition = (await load())[last]?.if
      expect(runs(condition, {}, "skipped")).toBe(false)
      expect(runs(condition, {}, "failure")).toBe(true)
    })
})
