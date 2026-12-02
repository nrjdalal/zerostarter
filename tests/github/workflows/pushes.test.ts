import { describe, expect, test } from "bun:test"
import { readdirSync } from "node:fs"
import { join } from "node:path"

import { YAML } from "bun"

import { root } from "./step"

type Workflow = { jobs: Record<string, { steps: { run?: string }[] }> }

const PUSH = /(?:^|&&|\|\||;|\bif|\bthen)\s*!?\s*git\s+push\b(.*)$/

const pushesIn = (script: string): string[] =>
  script
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("#") && !line.startsWith("echo"))
    .flatMap((line) => line.match(PUSH)?.[1] ?? [])

const safe = (args: string): boolean =>
  args.includes(" HEAD:refs/heads/canary") &&
  !/\bmain\b|--force|--mirror|--delete|--all|--prune|(^|\s)-[a-zA-Z]*[fd]\b|(^|\s)\+/.test(args)

const DIR = join(root, ".github/workflows")

describe("the workflows' pushes", () => {
  test("every push a workflow makes names canary as a fast-forward, never main and never a force", async () => {
    const found: string[] = []
    for (const file of readdirSync(DIR).filter((name) => name.endsWith(".yml"))) {
      const workflow = YAML.parse(await Bun.file(join(DIR, file)).text()) as Workflow
      for (const step of Object.values(workflow.jobs).flatMap((job) => job.steps)) {
        for (const args of pushesIn(step.run ?? "")) found.push(`${file}: git push${args}`)
      }
    }
    expect(found).toHaveLength(2)
    for (const push of found)
      expect({ push, safe: safe(push.split("git push")[1]) }).toEqual({ push, safe: true })
  })

  test("the check finds a push in each shell form and refuses main, a force and a bare branch name", () => {
    expect(
      pushesIn(
        'if ! git push origin main; then\n  a && git push -f origin x\n  b || ! git push origin y\n  echo "git push origin main"\n',
      ),
    ).toEqual([" origin main; then", " -f origin x", " origin y"])
    for (const args of [
      " origin main",
      " origin canary main",
      " origin HEAD:refs/heads/canary main",
      " -f origin HEAD:refs/heads/canary",
      " --force-with-lease origin HEAD:refs/heads/canary",
      " origin +HEAD:refs/heads/canary",
      " --delete origin HEAD:refs/heads/canary",
      " origin canary",
    ])
      expect({ args, safe: safe(args) }).toEqual({ args, safe: false })
    expect(safe(' --atomic origin HEAD:refs/heads/canary "${REFS[@]}"')).toBe(true)
  })
})
