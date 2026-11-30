import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { $ } from "bun"

type Step = { run?: string; uses?: string; with?: Record<string, unknown> }
type Job = {
  if?: string
  needs?: string | string[]
  outputs?: Record<string, string>
  permissions?: Record<string, string>
  "runs-on"?: string
  steps?: Step[]
}
type Workflow = {
  jobs: Record<string, Job>
  on: { pull_request?: { branches?: string[] } }
}

const root = join(import.meta.dir, "../../..")
const yml = await Bun.file(join(root, ".github/workflows/auto-check-build.yml")).text()
const workflow = Bun.YAML.parse(yml) as Workflow
const windows = Object.values(workflow.jobs).find((job) => job["runs-on"] === "windows-latest")
const changesName = [windows?.needs].flat()[0] ?? ""
const changes = workflow.jobs[changesName]
const detect = changes?.steps?.find((step) => step.run?.includes("GITHUB_OUTPUT"))?.run ?? ""

describe("auto-check-build's Windows job", () => {
  test("runs the whole suite on windows-latest for a pull request into canary or main", () => {
    expect(workflow.on.pull_request?.branches).toEqual(["canary", "main"])
    expect(windows?.steps?.some((step) => step.run === "bun run test")).toBe(true)
  })

  test("runs only when the change detector says tests/ changed, so any other pull request skips it", () => {
    expect(changes?.if).toBe("github.event_name == 'pull_request'")
    expect(windows?.if).toBe(`needs.${changesName}.outputs.tests == 'true'`)
    expect(changes?.outputs?.tests).toContain("outputs.tests")
  })

  test("holds no write scope and no secret", () => {
    for (const job of [changes, windows]) expect(job?.permissions).toEqual({ contents: "read" })
    expect(yml).not.toContain("secrets.")
  })

  describe("the change detector, run against a pull request's merge commit", () => {
    let dir = ""
    const git = (...args: string[]) => $`git ${args}`.cwd(dir).quiet()
    // A pull_request checkout is the merge commit refs/pull/<n>/merge, whose first parent is the base branch.
    const merge = async (file: string): Promise<string> => {
      await git("checkout", "-q", "-B", "base", "start")
      await git("checkout", "-q", "-b", `pr-${file.replaceAll("/", "-")}`)
      await Bun.write(join(dir, file), file)
      await git("add", ".")
      await git("commit", "-q", "-m", file)
      await git("checkout", "-q", "base")
      await Bun.write(join(dir, "base.txt"), file)
      await git("add", ".")
      await git("commit", "-q", "-m", "base moves")
      await git("merge", "-q", "--no-ff", "-m", "merge", `pr-${file.replaceAll("/", "-")}`)
      const output = `${dir}-output`
      await Bun.write(output, "")
      await $`${{ raw: detect }}`
        .cwd(dir)
        .env({ ...process.env, GITHUB_OUTPUT: output })
        .quiet()
        .nothrow()
      return (await Bun.file(output).text()).trim()
    }

    beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), "zs-detect-"))
      await git("init", "-q")
      await git("config", "user.email", "ci@example.com")
      await git("config", "user.name", "ci")
      await Bun.write(join(dir, "tests/a.test.ts"), "a")
      await git("add", ".")
      await git("commit", "-q", "-m", "start")
      await git("branch", "start")
    })
    afterAll(() => {
      rmSync(dir, { force: true, recursive: true })
      rmSync(`${dir}-output`, { force: true })
    })

    test("says true when the pull request touches a file under tests/", async () => {
      expect(await merge("tests/b.test.ts")).toBe("tests=true")
    })

    test("says false when it touches none, even though the base branch moved", async () => {
      expect(await merge("web/page.ts")).toBe("tests=false")
    })
  })
})
