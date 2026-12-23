import { expect, test } from "bun:test"

import { join } from "pathe"

import { root } from "../../root"

const REPO = "acme/app"
const HEAD = "a1b2c3"

const load = () => import(join(root, ".github/workflows/auto-clean-skipped.yml"))

const skippedRun = {
  conclusion: "skipped",
  event: "pull_request",
  head_branch: "canary",
  head_repository: { full_name: REPO },
  head_sha: HEAD,
  status: "completed",
}

const deletes = async (run: object, head = HEAD) => {
  const { jobs } = await load()
  const job = jobs["auto-clean-skipped"]
  const scope = {
    github: { event: { workflow_run: { ...skippedRun, ...run } }, repository: REPO },
    steps: { ship: { outputs: { head } } },
  }
  // WHY: these conditions use only operators JavaScript reads the same way, so the test runs the workflow's own text
  const holds = (condition: string) =>
    new Function(...Object.keys(scope), `return ${condition}`)(...Object.values(scope))
  return holds(job.if) && holds(job.steps.at(-1).if)
}

test("deletes a skipped copy at the head of the canary to main pull request", async () => {
  expect(await deletes({})).toBe(true)
})

test.each([
  ["a run that has not ended", { status: "in_progress" }],
  ["a run that passed", { conclusion: "success" }],
  ["a run that failed", { conclusion: "failure" }],
  ["a run that waits for approval", { conclusion: "action_required" }],
  ["a push run", { event: "push" }],
  ["another branch", { head_branch: "hotfix" }],
  ["a fork's canary", { head_repository: { full_name: "fork/app" } }],
  ["an older commit", { head_sha: "d4e5f6" }],
])("keeps %s", async (_, run) => {
  expect(await deletes(run)).toBe(false)
})

test("keeps the run when no canary to main pull request is open", async () => {
  expect(await deletes({}, "")).toBe(false)
})

test("starts at the end of each check that skips itself on that pull request", async () => {
  const { on } = await load()
  const skipping = []
  for (const file of new Bun.Glob(".github/workflows/*.yml").scanSync(root)) {
    const { jobs, name } = await import(join(root, file))
    if (Object.values<{ if?: string }>(jobs).some((job) => job.if?.includes("github.head_ref")))
      skipping.push(name)
  }
  expect(skipping.length).toBeGreaterThan(0)
  expect(on.workflow_run.workflows).toEqual(expect.arrayContaining(skipping))
  expect(on.workflow_run.types).toEqual(["completed"])
  expect(on.workflow_run.branches).toEqual(["canary"])
})

test("reads the head of the open pull request from this repo's canary into main", async () => {
  const { jobs } = await load()
  expect(jobs["auto-clean-skipped"].steps[0].run).toContain(
    "pulls?state=open&base=main&head=${{ github.repository_owner }}:canary",
  )
})

test("holds the right to delete a run on its one job alone, and a failed step fails nothing", async () => {
  const { jobs, permissions } = await load()
  expect(permissions).toEqual({})
  expect(Object.keys(jobs)).toEqual(["auto-clean-skipped"])
  const job = jobs["auto-clean-skipped"]
  expect(job.permissions).toEqual({ actions: "write", "pull-requests": "read" })
  for (const step of job.steps) expect(step["continue-on-error"]).toBe(true)
})
