import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { YAML } from "bun"

export const root = join(import.meta.dir, "../../..")

type Workflow = { jobs: Record<string, { steps: { name?: string; run?: string }[] }> }

// A step's shell, lifted out of the workflow by its name; an expression inside run would be spliced in by Actions before bash reads it, so the steps under test take every value through env.
export const stepScript = async (file: string, name: string): Promise<string> => {
  const workflow = YAML.parse(
    await Bun.file(join(root, ".github/workflows", file)).text(),
  ) as Workflow
  const step = Object.values(workflow.jobs)
    .flatMap((job) => job.steps)
    .find((s) => s.name === name)
  if (!step?.run) throw new Error(`${file} has no step named "${name}"`)
  if (step.run.includes("${{")) throw new Error(`"${name}" reads an expression inside run`)
  return step.run
}

// The stubs are shebang scripts found through a colon-joined PATH, which Windows can neither exec nor split, so these runs hold on posix alone.
export const canExecStubs = process.platform !== "win32"

export const scratch = (prefix: string): string => mkdtempSync(join(tmpdir(), prefix))

export const git = (cwd: string, ...args: string[]): string => {
  const proc = Bun.spawnSync(["git", ...args], { cwd, stderr: "pipe", stdout: "pipe" })
  if (proc.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${proc.stderr.toString()}`)
  return proc.stdout.toString().trim()
}

export const commit = (cwd: string, message: string): string => {
  git(cwd, "add", "-A")
  git(cwd, "commit", "-q", "--allow-empty", "-m", message)
  return git(cwd, "rev-parse", "HEAD")
}

// A repository with its own identity, so a commit made in it never reads the machine's git config.
export const repo = (dir: string, ...init: string[]): string => {
  git(dir, "init", "-q", ...init)
  git(dir, "config", "user.name", "t")
  git(dir, "config", "user.email", "t@t.t")
  git(dir, "config", "commit.gpgsign", "false")
  git(dir, "config", "tag.gpgsign", "false")
  return dir
}

export const stub = (dir: string, name: string, body: string): void => {
  writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 })
}

// Runs the step as Actions does, bash with errexit and pipefail, the stubs first on PATH.
export const runStep = (
  script: string,
  cwd: string,
  stubs: string,
  env: Record<string, string>,
): { code: number; output: string } => {
  const proc = Bun.spawnSync(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
    cwd,
    env: { ...process.env, ...env, PATH: `${stubs}:${process.env.PATH}` },
    stderr: "pipe",
    stdout: "pipe",
  })
  return { code: proc.exitCode ?? 1, output: proc.stdout.toString() + proc.stderr.toString() }
}
