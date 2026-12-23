import { dirname, join } from "pathe"

import { exists } from "@/io"
import { ok, run, runTail } from "@/spawn"

const GITPICK = "gitpick@6.1.1"

// Install dependencies in `dir`, showing a rolling window of bun's output that collapses to a done step, keeping the tail (which carries bun's "N packages installed [time]" summary line). Runs the fork's lifecycle scripts (git hooks via prepare, catalog sync) as a normal `bun install` would.
export const bunInstall = async (dir: string): Promise<void> => {
  await runTail("bun", ["install"], {
    cwd: dir,
    done: "Installed dependencies",
    label: "Installing dependencies",
  })
}

// Last-resort probe that bun is on PATH (injectable so tests can force either branch); rejects when bun is absent.
const bunOnPath = async (): Promise<void> => {
  if (!(await ok("bun", ["--version"]))) throw new Error("bun is not on PATH")
}

// Whether bun is usable. Trusts two signals before spawning, because a bare `bun --version` can misfire even when bun is present (notably on Windows): running under the Bun runtime (bunx --bun / bun run) and being invoked via bunx (npm_config_user_agent starts with "bun/") both guarantee bun. Only when neither holds do we fall back to the spawn probe. All three inputs default to the live process and are injectable for tests.
export const bunAvailable = async (
  probe: () => void | Promise<void> = bunOnPath,
  bunRuntime: boolean = Boolean(process.versions.bun),
  userAgent: string = process.env.npm_config_user_agent || "",
): Promise<boolean> => {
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
export const fetchZerostarter = async (dir: string, ref = "main"): Promise<void> => {
  await run("bunx", ["--bun", GITPICK, `https://github.com/nrjdalal/zerostarter/tree/${ref}`, dir])
}

export const overlayZerostarter = async (dir: string, ref = "main"): Promise<void> => {
  await run("bunx", [
    "--bun",
    GITPICK,
    `https://github.com/nrjdalal/zerostarter/tree/${ref}`,
    dir,
    "-o",
  ])
}

// Read the starter's .gitpickignore from GitHub (gitpick never copies it into a fork).
export const fetchGitpickignore = async (ref = "main"): Promise<string> => {
  const url = `https://raw.githubusercontent.com/nrjdalal/zerostarter/${ref}/.gitpickignore`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Could not fetch .gitpickignore from ${ref} (HTTP ${res.status}).`)
  return res.text()
}

export const gitIsClean = async (dir: string): Promise<boolean> =>
  (await run("git", ["status", "--porcelain"], dir)).trim() === ""

export const gitRestore = async (dir: string, paths: string[]): Promise<void> => {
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

export const gitResetHard = async (dir: string): Promise<void> => {
  await run("git", ["reset", "--hard", "HEAD"], dir)
  await run("git", ["clean", "-fd"], dir)
}

export const requireCleanRepo = async (
  dir: string,
  notGitMsg: string,
  dirtyMsg: string,
): Promise<void> => {
  if (!exists(join(dir, ".git"))) throw new Error(notGitMsg)
  if (!(await gitIsClean(dir))) throw new Error(dirtyMsg)
}

export const requireGitIdentity = async (dir: string): Promise<void> => {
  // WHY: git reads the identity `dir` itself will have, `includeIf "gitdir:"` rules counted and a surrounding repo's own config not, and it fails on a path missing more than its last part.
  let gitDir = join(dir, ".git")
  while (!exists(dirname(gitDir))) gitDir = dirname(gitDir)
  for (const ident of ["GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"]) {
    if (await ok("git", [`--git-dir=${gitDir}`, "var", ident])) continue
    throw new Error(
      `Git is missing a name or email for its commits. Set both, then run this again:

  git config --global user.name "Your Name"
  git config --global user.email "you@example.com"`,
    )
  }
}

export const withRollback = async <T>(
  dir: string,
  onFail: string,
  fn: () => Promise<T> | T,
): Promise<T> => {
  try {
    return await fn()
  } catch (err) {
    await gitResetHard(dir)
    console.log(onFail)
    throw err
  }
}

export const gitInit = async (dir: string): Promise<void> => {
  await run("git", ["init", "-q", "-b", "canary"], dir)
}

export const gitBranch = async (dir: string, name: string): Promise<void> => {
  await run("git", ["branch", name], dir)
}

export const gitCommitAll = async (dir: string, message: string): Promise<void> => {
  await run("git", ["add", "-A"], dir)
  try {
    await run("git", ["commit", "--no-verify", "-q", "-m", message], dir)
  } catch {
    // nothing to commit
  }
}
