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

const called: [string, object, string, boolean][] = [
  [
    "a call from a publish after a ship",
    { event: { action: "completed" }, head_ref: "" },
    "",
    true,
  ],
  ["a call from a publish by hand", { event: {}, head_ref: "" }, "", true],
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
  ["cli-check", "cli-check", [...first, ...called]],
])("%s, the %s job", (name, job, cases) => {
  test.each(cases)("%s", async (_, github, plan, expected) => {
    const { jobs } = await import(join(root, `.github/workflows/${name}.yml`))
    const condition = jobs[job].if.replace(/^\$\{\{|\}\}$/g, "")
    // WHY: a job's `if` uses only operators JavaScript reads the same way, so the test runs the workflow's own text
    const runs = new Function("github", "needs", "cancelled", `return ${condition}`)
    expect(runs(github, { plan: { result: plan } }, () => false)).toBe(expected)
  })
})

describe("cli-release, the publish job", () => {
  const comment = { comment: { body: "/release", user: { login: "acme" } } }
  test.each([
    ["push", "success", "success", true],
    ["push", "success", "failure", false],
    ["push", "failure", "success", false],
    ["push", "success", "skipped", false],
    ["workflow_run", "success", "success", true],
    ["workflow_run", "success", "failure", false],
    ["issue_comment", "skipped", "skipped", true],
  ])("on %s, with test %s and cli-check %s", async (event_name, tests, check, expected) => {
    const { jobs } = await import(join(root, ".github/workflows/cli-release.yml"))
    const scope = {
      always: () => true,
      cancelled: () => false,
      github: {
        event: { ...comment, workflow_run: { conclusion: "success" } },
        event_name,
        repository_owner: "acme",
      },
      needs: { check: { result: check }, test: { result: tests } },
      startsWith: (text: string, start: string) => text.startsWith(start),
    }
    const runs = new Function(...Object.keys(scope), `return ${jobs.release.if}`)
    expect(runs(...Object.values(scope))).toBe(expected)
  })

  test("needs the tests and cli-check, which start on the same events", async () => {
    const { jobs } = await import(join(root, ".github/workflows/cli-release.yml"))
    expect(jobs.release.needs).toEqual(["test", "check"])
    expect(jobs.check.uses).toBe("./.github/workflows/cli-check.yml")
    expect(jobs.check.if).toBe(jobs.test.if)
  })
})

test("a newer run cancels cli-check on the same pull request alone", async () => {
  const { concurrency } = await import(join(root, ".github/workflows/cli-check.yml"))
  const group = (run_id: number, number?: number) =>
    concurrency.group.replace(/\$\{\{(.*?)\}\}/g, (_: string, expression: string) =>
      new Function("github", `return ${expression}`)({
        event: { pull_request: { number } },
        ref: "refs/heads/canary",
        run_id,
        workflow: "cli-check",
      }),
    )
  expect(group(1, 7)).toBe(group(2, 7))
  expect(group(1)).not.toBe(group(2))
})
