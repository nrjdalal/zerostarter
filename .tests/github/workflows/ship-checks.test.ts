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

describe("cli-release", () => {
  const starts = async (job: string, event_name: string, tested = "", tests = "", check = "") => {
    const { jobs } = await import(join(root, ".github/workflows/cli-release.yml"))
    const scope = {
      always: () => true,
      cancelled: () => false,
      github: {
        event: {
          comment: { body: "/release", user: { login: "acme" } },
          workflow_run: { conclusion: "success" },
        },
        event_name,
        ref: "refs/heads/canary",
        repository_owner: "acme",
      },
      needs: { check: { result: check }, tag: { outputs: { tested } }, test: { result: tests } },
      startsWith: (text: string, start: string) => text.startsWith(start),
    }
    return new Function(...Object.keys(scope), `return ${jobs[job].if}`)(...Object.values(scope))
  }

  test.each([
    ["push", "", "success", "success", true],
    ["push", "", "failure", "success", false],
    ["push", "", "cancelled", "success", false],
    ["push", "", "success", "skipped", false],
    ["workflow_run", "true", "skipped", "success", true],
    ["workflow_run", "true", "skipped", "failure", false],
    ["workflow_run", "false", "success", "success", true],
    ["workflow_run", "false", "failure", "success", false],
    ["workflow_run", "false", "cancelled", "success", false],
    ["workflow_run", "false", "skipped", "success", false],
    ["workflow_run", "", "skipped", "success", false],
    ["issue_comment", "", "skipped", "skipped", true],
  ])(
    "the publish job on %s, with tested '%s', test %s and cli-check %s",
    async (event, tested, tests, check, expected) => {
      expect(await starts("release", event, tested, tests, check)).toBe(expected)
    },
  )

  test.each([
    ["push", "", true],
    ["workflow_run", "true", false],
    ["workflow_run", "false", true],
    ["workflow_run", "", true],
    ["release", "true", false],
    ["workflow_dispatch", "true", false],
    ["workflow_dispatch", "false", true],
    ["issue_comment", "", false],
  ])("the tests on %s, with tested '%s'", async (event, tested, expected) => {
    expect(await starts("test", event, tested)).toBe(expected)
  })

  test("the publish job needs the tests and cli-check, which start on the same events", async () => {
    const { jobs } = await import(join(root, ".github/workflows/cli-release.yml"))
    expect(jobs.release.needs).toEqual(["tag", "test", "check"])
    expect(jobs.check.uses).toBe("./.github/workflows/cli-check.yml")
    expect(jobs.test.if).toContain(`(${jobs.check.if})`)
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
  expect(concurrency["cancel-in-progress"]).toBe(true)
})
