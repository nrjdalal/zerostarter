import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { root } from "../../root"

const REPO = "acme/app"

const pullRequest = (
  head_ref: string,
  { action = "synchronize", actor = "someone", from = REPO } = {},
) => ({
  actor,
  event: { action, pull_request: { head: { repo: { full_name: from } } } },
  head_ref,
  repository: REPO,
})

const first: [string, object, string, boolean][] = [
  ["a person's push to this repo's canary, into main", pullRequest("canary"), "", false],
  ["a fork's canary into main", pullRequest("canary", { from: "fork/app" }), "", true],
  ["another branch into main", pullRequest("hotfix"), "", true],
  [
    "the workflow token's push to canary, into main",
    pullRequest("canary", { actor: "github-actions[bot]" }),
    "",
    true,
  ],
  ["a person opening canary into main", pullRequest("canary", { action: "opened" }), "", true],
  ["a person reopening canary into main", pullRequest("canary", { action: "reopened" }), "", true],
  ["a push to canary", { actor: "someone", event: {}, head_ref: "", repository: REPO }, "", true],
]

const last: [string, object, string, boolean][] = [
  ["a plan that skipped", {}, "skipped", false],
  ["a plan that failed", {}, "failure", true],
]

describe.each([
  ["auto-check-build", "auto-check-build", first],
  ["auto-e2e", "plan", first],
  ["auto-e2e", "e2e", last],
  ["auto-test", "plan", first],
  ["auto-test", "test", last],
  ["cli-check", "cli-check", first],
])("%s, the %s job", (name, job, cases) => {
  test.each(cases)("%s", async (_, github, plan, expected) => {
    const { jobs } = await import(join(root, `.github/workflows/${name}.yml`))
    const condition = jobs[job].if.replace(/^\$\{\{|\}\}$/g, "")
    // WHY: a job's `if` uses only operators JavaScript reads the same way, so the test runs the workflow's own text
    const runs = new Function("github", "needs", "cancelled", `return ${condition}`)
    expect(runs(github, { plan: { result: plan } }, () => false)).toBe(expected)
  })
})
