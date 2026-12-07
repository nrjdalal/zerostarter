import { join } from "node:path"

import { exists } from "@/io"
import { ok, run, runTail } from "@/spawn"

const GITPICK = "gitpick@6.1.1"

// Install dependencies in `dir`, showing a rolling window of bun's output that collapses to a done step, keeping the tail (which carries bun's "N packages installed [time]" summary line). Runs the fork's lifecycle scripts (git hooks via prepare, catalog sync) as a normal `bun install` would.
export async function bunInstall(dir: string): Promise<void> {
  await runTail("bun", ["install"], {
    cwd: dir,
    label: "Installing dependencies",
    done: "Installed dependencies",
  })
}

// Last-resort probe that bun is on PATH (injectable so tests can force either branch); rejects when bun is absent.
const bunOnPath = async (): Promise<void> => {
  if (!(await ok("bun", ["--version"]))) throw new Error("bun is not on PATH")
}

// Whether bun is usable. Trusts two signals before spawning, because a bare `bun --version` can misfire even when bun is present (notably on Windows): running under the Bun runtime (bunx --bun / bun run) and being invoked via bunx (npm_config_user_agent starts with "bun/") both guarantee bun. Only when neither holds do we fall back to the spawn probe. All three inputs default to the live process and are injectable for tests.
export async function bunAvailable(
  probe: () => void | Promise<void> = bunOnPath,
  bunRuntime: boolean = Boolean(process.versions.bun),
  userAgent: string = process.env.npm_config_user_agent || "",
): Promise<boolean> {
  if (bunRuntime) return true
  if (userAgent.startsWith("bun/")) return true
  try {
    await probe()
    return true
  } catch {
    return false
  }
}

// --bun runs gitpick under the Bun runtime, not Node.
export async function fetchZerostarter(dir: string, ref = "main"): Promise<void> {
  await run("bunx", ["--bun", GITPICK, `https://github.com/nrjdalal/zerostarter/tree/${ref}`, dir])
}

export async function overlayZerostarter(dir: string, ref = "main"): Promise<void> {
  await run("bunx", [
    "--bun",
    GITPICK,
    `https://github.com/nrjdalal/zerostarter/tree/${ref}`,
    dir,
    "-o",
  ])
}

// Read the starter's .gitpickignore from GitHub (gitpick never copies it into a fork).
export async function fetchGitpickignore(ref = "main"): Promise<string> {
  const url = `https://raw.githubusercontent.com/nrjdalal/zerostarter/${ref}/.gitpickignore`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Could not fetch .gitpickignore from ${ref} (HTTP ${res.status}).`)
  return res.text()
}

export async function gitIsClean(dir: string): Promise<boolean> {
  return (await run("git", ["status", "--porcelain"], dir)).trim() === ""
}

export async function gitRestore(dir: string, paths: string[]): Promise<void> {
  for (const path of paths) {
    try {
      await run("git", ["checkout", "--", path], dir)
      // drop overlay-added files the fork does not track (e.g. a starter migration under a preserved dir)
      await run("git", ["clean", "-fd", "--", path], dir)
    } catch {
      // not tracked in the fork; keep the overlaid version
    }
  }
}

export async function gitResetHard(dir: string): Promise<void> {
  await run("git", ["reset", "--hard", "HEAD"], dir)
  await run("git", ["clean", "-fd"], dir)
}

export async function requireCleanRepo(
  dir: string,
  notGitMsg: string,
  dirtyMsg: string,
): Promise<void> {
  if (!exists(join(dir, ".git"))) throw new Error(notGitMsg)
  if (!(await gitIsClean(dir))) throw new Error(dirtyMsg)
}

export async function withRollback(
  dir: string,
  onFail: string,
  fn: () => Promise<void> | void,
): Promise<void> {
  try {
    await fn()
  } catch (err) {
    await gitResetHard(dir)
    console.log(onFail)
    throw err
  }
}

export async function gitInit(dir: string): Promise<void> {
  await run("git", ["init", "-q", "-b", "canary"], dir)
}

export async function gitBranch(dir: string, name: string): Promise<void> {
  await run("git", ["branch", name], dir)
}

export async function gitCommitAll(dir: string, message: string): Promise<void> {
  await run("git", ["add", "-A"], dir)
  try {
    await run("git", ["commit", "--no-verify", "-q", "-m", message], dir)
  } catch {
    // nothing to commit
  }
}
