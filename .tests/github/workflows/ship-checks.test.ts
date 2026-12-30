import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { root } from "../../root"
import { tmpDir } from "../../tmp"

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

const first: [string, object, boolean][] = [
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

const called: [string, object, boolean][] = [
  ["a call from a publish after a ship", { event: { action: "completed" }, head_ref: "" }, true],
]

describe.each([
  ["auto-check-build", "auto-check-build", first],
  ["auto-e2e", "e2e", first],
  ["auto-test", "test", first],
  ["cli-check", "cli-check", [...first, ...called]],
])("%s, the %s job", (name, job, cases) => {
  test.each(cases)("%s", async (_, github, expected) => {
    const { jobs } = await import(join(root, `.github/workflows/${name}.yml`))
    const condition = jobs[job].if.replace(/^\$\{\{|\}\}$/g, "")
    // WHY: a job's `if` uses only operators JavaScript reads the same way, so the test runs the workflow's own text
    const runs = new Function("github", `return ${condition}`)
    expect(runs(github)).toBe(expected)
  })
})

describe("cli-release", () => {
  test.each([
    ["push", "", "success", "success", true, true],
    ["push", "", "failure", "success", true, false],
    ["push", "", "success", "skipped", true, false],
    ["workflow_run", "true", "skipped", "success", false, true],
    ["workflow_run", "true", "skipped", "failure", false, false],
    ["workflow_run", "false", "success", "success", true, true],
    ["workflow_run", "false", "failure", "success", true, false],
    ["workflow_run", "false", "cancelled", "success", true, false],
    ["workflow_run", "", "skipped", "success", true, false],
    ["release", "true", "skipped", "success", false, true],
    ["workflow_dispatch", "true", "skipped", "success", false, true],
    ["issue_comment", "", "skipped", "skipped", false, true],
  ])(
    "on %s, with tested '%s', test %s and cli-check %s: the tests start %s, the publish job %s",
    async (event_name, tested, tests, check, testing, publishing) => {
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
      const runs = new Function(
        ...Object.keys(scope),
        `return [${jobs.test.if}, ${jobs.release.if}]`,
      )
      expect(runs(...Object.values(scope))).toEqual([testing, publishing])
    },
  )

  test("the publish job needs the tests and cli-check, which start on the same events", async () => {
    const { jobs } = await import(join(root, ".github/workflows/cli-release.yml"))
    expect(jobs.release.needs).toEqual(["tag", "test", "check"])
    expect(jobs.check.uses).toBe("./.github/workflows/cli-check.yml")
    expect(jobs.test.if).toContain(`(${jobs.check.if})`)
  })
})

describe("cli-check-windows", () => {
  test.each([
    ["a pull request into canary", "canary", true],
    ["a pull request into main", "main", false],
    ["a push, or a call from a publish", "", false],
  ])("on %s", async (_, base_ref, expected) => {
    const { jobs } = await import(join(root, ".github/workflows/cli-check.yml"))
    const runs = new Function("github", `return ${jobs["cli-check-windows"].if}`)
    expect(runs({ base_ref })).toBe(expected)
  })

  test("it runs the publish job's own tests", async () => {
    const { jobs } = await import(join(root, ".github/workflows/cli-check.yml"))
    const publish = await import(join(root, ".github/workflows/cli-release.yml"))
    const commands = ({ steps }: { steps: { env?: object; run?: string }[] }) =>
      steps.filter(({ run }) => run).map(({ env, run }) => ({ env, run }))
    expect(jobs["cli-check-windows"]["runs-on"]).toBe("windows-latest")
    expect(publish.jobs.test.strategy.matrix.os).toContain("windows-latest")
    expect(commands(jobs["cli-check-windows"])).toEqual(commands(publish.jobs.test))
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

// WHY: a step's own shell lines run here as GitHub runs them, with bash -e, against stand-ins, so Windows has no part in it
const steps = describe.skipIf(process.platform === "win32")

const run = async (script: string, env: Record<string, string>) => {
  const out = Bun.spawn(["bash", "-e", "-c", script], {
    env: { ...process.env, ...env },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [code, stdout] = await Promise.all([out.exited, new Response(out.stdout).text()])
  return { code, stdout }
}

steps("auto-canary-into-main", () => {
  test.each([
    ["this repo's canary", [{ head: { label: "acme:canary" }, number: 7 }], "#7 already exists"],
    [
      "a fork's canary",
      [{ head: { label: "someone:canary" }, number: 8 }],
      "created a pull request",
    ],
    [
      "a fork's canary and this repo's",
      [
        { head: { label: "someone:canary" }, number: 8 },
        { head: { label: "acme:canary" }, number: 7 },
      ],
      "#7 already exists",
    ],
    ["none", [], "created a pull request"],
  ])("with %s open into main, it answers for this repo's own", async (_, pulls, expected) => {
    const { jobs } = await import(join(root, ".github/workflows/auto-canary-into-main.yml"))
    const step = jobs["auto-canary-into-main"].steps.find(
      ({ id }: { id?: string }) => id === "release",
    )
    const script = step.run
      .replaceAll("${{ github.repository }}", REPO)
      .replaceAll("${{ github.repository_owner }}", "acme")
    // WHY: GitHub's list keeps the pull requests whose head carries the owner and the branch asked for
    const gh = `gh() {
      case "$2" in
        */compare/*) echo 3 ;;
        */pulls*) jq --arg head "\${2##*head=}" 'map(select(.head.label == $head))' <<< "$PULLS" | jq -r "$4" ;;
        create) echo "created a pull request" ;;
      esac
    }`
    const out = await run(`${gh}\n${script}`, {
      GITHUB_OUTPUT: join(tmpDir("canary-into-main"), "output"),
      PULLS: JSON.stringify(pulls),
    })
    expect(out.code).toBe(0)
    expect(out.stdout).toContain(expected)
  })
})

test.each([
  ["this repo's canary", "canary", REPO, true, true],
  ["this repo's canary, closed with no merge", "canary", REPO, false, false],
  ["another branch", "hotfix", REPO, true, false],
  ["a fork's canary", "canary", "fork/app", true, false],
])("auto-release after %s closes into main", async (_, ref, full_name, merged, expected) => {
  const { jobs } = await import(join(root, ".github/workflows/auto-release.yml"))
  const runs = new Function("github", `return ${jobs["update-changelog"].if}`)
  const event = { pull_request: { head: { ref, repo: { full_name } }, merged } }
  expect(runs({ event, repository: REPO })).toBe(expected)
})

steps("the publish job builds the commit that was approved", () => {
  const SEEN = "a".repeat(40)
  const LATER = "b".repeat(40)
  const COMMENT_AT = "2026-01-02T10:00:00Z"
  const ref = "feat/a&b"
  const approve = async (head: string, activity: object[] | number) => {
    const { jobs } = await import(join(root, ".github/workflows/cli-release.yml"))
    const step = jobs.release.steps.find(({ name }: { name: string }) => name === "Release Package")
    const from = step.run.indexOf("PR_NUMBER=")
    const to = step.run.indexOf('TAG="test"')
    expect(from).toBeGreaterThan(-1)
    expect(to).toBeGreaterThan(from)
    expect(step.env.COMMENT_AT).toBe("${{ github.event.comment.created_at }}")
    await using server = Bun.serve({
      fetch: (request) => {
        const url = new URL(request.url)
        if (url.pathname === `/repos/${REPO}/pulls/7`)
          return Response.json({ head: { ref, repo: { full_name: REPO }, sha: head } })
        if (url.pathname !== `/repos/${REPO}/activity`) return new Response(null, { status: 404 })
        if (typeof activity === "number") return new Response(null, { status: activity })
        return Response.json(url.searchParams.get("ref") === `refs/heads/${ref}` ? activity : [])
      },
      hostname: "127.0.0.1",
      port: 0,
    })
    const script = step.run
      .slice(from, to)
      .replaceAll("https://api.github.com", server.url.origin)
      .replaceAll("${{ secrets.GITHUB_TOKEN }}", "stand-in")
    return await run(`git() { echo "$1 $2"; }\n${script}`, {
      COMMENT_AT,
      GITHUB_REPOSITORY: REPO,
      PR_URL: `https://api.github.com/repos/${REPO}/pulls/7`,
    })
  }

  test("a push before the comment is built", async () => {
    const out = await approve(SEEN, [{ after: SEEN, timestamp: "2026-01-02T09:59:59Z" }])
    expect(out).toEqual({ code: 0, stdout: `checkout ${SEEN}\n` })
  })

  test.each([
    ["a push after the comment", LATER, [{ after: LATER, timestamp: "2026-01-02T10:01:00Z" }]],
    ["a push in the comment's own second", LATER, [{ after: LATER, timestamp: COMMENT_AT }]],
    ["a push list behind the head", LATER, [{ after: SEEN, timestamp: "2026-01-02T09:59:59Z" }]],
    ["an empty push list", SEEN, []],
    ["a push list the job may not read", SEEN, 403],
  ])("%s stops the job", async (_, head, activity) => {
    const out = await approve(head, activity)
    expect(out.code).toBe(1)
    expect(out.stdout).not.toContain("checkout")
    expect(out.stdout).toContain("comment again")
  })
})

test("event values reach a script as variables", async () => {
  const inline: string[] = []
  for (const file of new Bun.Glob(".github/workflows/*.yml").scanSync({ cwd: root, dot: true })) {
    const { jobs } = await import(join(root, file))
    for (const job of Object.values<{ steps?: { run?: string; with?: { script?: string } }[] }>(
      jobs,
    ))
      for (const step of job.steps ?? [])
        for (const script of [step.run, step.with?.script])
          for (const [value] of script?.matchAll(
            /\$\{\{.*?github(\.(event|head_ref|ref|ref_name|base_ref)\b|\[).*?\}\}/g,
          ) ?? [])
            inline.push(`${file}: ${value}`)
  }
  expect(inline).toEqual([])
})
