import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { YAML } from "bun"

export const root = join(import.meta.dir, "../../..")

type Workflow = { jobs: Record<string, { steps: { name?: string; run?: string }[] }> }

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

export const canExecStubs = process.platform !== "win32"

export const DRAFT_STEP = "Move the version and the changelog forward to what the window has earned"
export const SHIP_STEP = "Tag the ship, publish its page and level canary"
export const BOT_REFS = /^refs\/(heads\/canary|tags\/v\d+\.\d+\.\d+)$/

export const SVGS = [".github/assets/graph-build.svg", "web/next/public/marketing/graph-build.svg"]

const EPOCH = 1_767_225_600
let tick = 0

const dated = (): Record<string, string> => {
  tick += 1
  const at = `@${EPOCH + tick} +0000`
  return { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }
}

export const git = (cwd: string, ...args: string[]): string => {
  const proc = Bun.spawnSync(["git", ...args], {
    cwd,
    env: { ...process.env, ...dated() },
    stderr: "pipe",
    stdout: "pipe",
  })
  if (proc.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${proc.stderr.toString()}`)
  return proc.stdout.toString().trim()
}

const repo = (dir: string, ...init: string[]): void => {
  git(dir, "init", "-q", ...init)
  git(dir, "config", "user.name", "t")
  git(dir, "config", "user.email", "t@t.t")
  git(dir, "config", "commit.gpgsign", "false")
  git(dir, "config", "tag.gpgsign", "false")
}

const stub = (dir: string, name: string, body: string): void => {
  writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 })
}

export const write = (base: string, path: string, text: string): void => {
  mkdirSync(dirname(join(base, path)), { recursive: true })
  writeFileSync(join(base, path), text)
}

export type Run = { code: number; output: string }

export type World = Awaited<ReturnType<typeof world>>

export const world = async (options: { changelog?: boolean; first?: string } = {}) => {
  const { changelog = true, first = "feat: first" } = options
  const draftStep = await stepScript("auto-canary-into-main.yml", DRAFT_STEP)
  const shipStep = await stepScript("auto-release.yml", SHIP_STEP)
  const dir = mkdtempSync(join(tmpdir(), "ship-"))
  const origin = join(dir, "origin.git")
  const seed = join(dir, "seed")
  const runner = join(dir, "runner")
  const shipper = join(dir, "shipper")
  const stubs = join(dir, "stubs")
  const log = join(dir, "calls.log")
  const released = join(dir, "released")
  mkdirSync(seed)
  mkdirSync(stubs)
  writeFileSync(log, "")
  writeFileSync(released, "v0.1.0\n")
  git(dir, "init", "-q", "--bare", "-b", "canary", origin)
  repo(seed, "-b", "canary")
  write(seed, "package.json", '{ "name": "x", "version": "0.1.0" }\n')
  if (changelog) write(seed, "CHANGELOG.md", "## v0.1.0\n\n- First\n")
  for (const svg of SVGS) write(seed, svg, "<svg>old</svg>\n")
  copyFileSync(join(root, "changelog.config.json"), join(seed, "changelog.config.json"))
  git(seed, "add", "-A")
  git(seed, "commit", "-q", "-m", first)
  if (changelog) git(seed, "tag", "v0.1.0")
  git(seed, "branch", "main")
  git(seed, "remote", "add", "origin", origin)
  git(seed, "push", "-q", "origin", "canary", "main", "--tags")
  for (const clone of [runner, shipper]) {
    git(dir, "clone", "-q", origin, clone)
    repo(clone)
  }
  const pushes = join(dir, "pushes.log")
  writeFileSync(pushes, "")
  write(
    origin,
    "hooks/pre-receive",
    [
      "#!/bin/bash",
      `[ ! -f ${join(dir, "refuse")} ] || exit 1`,
      "while read -r old new ref; do",
      `  kind=ff; case "$old" in *[!0]*) git merge-base --is-ancestor "$old" "$new" || kind=rewrite ;; esac`,
      `  echo "\${PUSHER:-harness} $ref $kind" >> ${pushes}`,
      "done",
      "",
    ].join("\n"),
  )
  chmodSync(join(origin, "hooks/pre-receive"), 0o755)
  const bun = process.execPath
  const record = `args=("$@"); printf '%s %s\\n' "$(basename "$0")" "\${args[*]//$'\\n'/\\\\n}" >> ${log}`
  stub(
    stubs,
    "bun",
    [
      record,
      `[ -n "$FAIL_AT" ] && [ "$FAIL_AT" = "$1" ] && exit 1`,
      `case "$1" in`,
      `  install|fmt) exit 0 ;;`,
      `  packages/scripts/src/build-sizes.ts) for f in ${SVGS.join(" ")}; do echo "<svg>$(git rev-parse --short HEAD)</svg>" > "$f"; done ;;`,
      `  packages/scripts/src/changelog-draft.ts) [ -n "$MIDDRAFT" ] && eval "$MIDDRAFT"; exec "${bun}" "${root}/$1" ;;`,
      `  packages/*) s="$1"; shift; exec "${bun}" "${root}/$s" "$@" ;;`,
      `  -e) shift; exec "${bun}" -e "$(echo "$1" | sed "s|./packages/|${root}/packages/|g")" ;;`,
      `  *) exec "${bun}" "$@" ;;`,
      `esac`,
    ].join("\n"),
  )
  stub(
    stubs,
    "bunx",
    [
      record,
      `[ -n "$FAIL_AT" ] && [ "$FAIL_AT" = "$1" ] && exit 1`,
      `if [ "$1" = changelogen ]; then shift; exec "${bun}" "${root}/node_modules/changelogen/dist/cli.mjs" "$@" --noAuthors; fi`,
      `if [ "$1" = turbo ] && [ -n "$MIDRUN" ]; then eval "$MIDRUN"; fi`,
      `exit 0`,
    ].join("\n"),
  )
  stub(
    stubs,
    "gh",
    [
      record,
      `if [ "$1 $2" = "release view" ]; then grep -qx "$3" ${released}; exit; fi`,
      `if [ "$1 $2" = "release create" ]; then [ -n "$GH_FAIL" ] && exit 1; echo "$3" >> ${released}; fi`,
    ].join("\n"),
  )
  const clock = join(dir, "clock")
  stub(
    stubs,
    "git",
    [
      `n=$(( $(cat ${clock}) + 1 )); echo "$n" > ${clock}`,
      `export GIT_AUTHOR_DATE="@$((${EPOCH} + n)) +0000" GIT_COMMITTER_DATE="@$((${EPOCH} + n)) +0000"`,
      `exec "${Bun.which("git")}" "$@"`,
    ].join("\n"),
  )
  const env = { GH_TOKEN: "t", GITHUB_REPOSITORY: "o/r", GITHUB_TOKEN: "" }
  const runStep = (cwd: string, script: string, extra: Record<string, string>): Run => {
    writeFileSync(clock, `${tick}\n`)
    const proc = Bun.spawnSync(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
      cwd,
      env: {
        ...process.env,
        ...env,
        ...extra,
        PATH: `${stubs}:${process.env.PATH}`,
        PUSHER: "bot",
      },
      stderr: "pipe",
      stdout: "pipe",
    })
    tick = Number(readFileSync(clock, "utf8"))
    return { code: proc.exitCode ?? 1, output: proc.stdout.toString() + proc.stderr.toString() }
  }
  return {
    at: (ref: string): string => git(origin, "rev-parse", ref),
    botPushes: (): { kind: string; ref: string }[] =>
      readFileSync(pushes, "utf8")
        .split("\n")
        .filter((line) => line.startsWith("bot "))
        .map((line) => {
          const [, ref, kind] = line.split(" ")
          return { kind, ref }
        }),
    calls: (): string[] => readFileSync(log, "utf8").trim().split("\n").filter(Boolean),
    clearCalls: (): void => writeFileSync(log, ""),
    dir,
    draft: (extra: Record<string, string> = {}): Run => {
      git(runner, "fetch", "-q", "--tags", "--prune", "--prune-tags", "origin")
      git(runner, "checkout", "-q", "-f", "-B", "canary", "origin/canary")
      return runStep(runner, draftStep, extra)
    },
    draftLater: (): (() => Run) => {
      git(runner, "fetch", "-q", "--tags", "--prune", "--prune-tags", "origin")
      git(runner, "checkout", "-q", "-f", "-B", "canary", "origin/canary")
      return () => runStep(runner, draftStep, {})
    },
    refuse: (on: boolean): void => {
      if (on) writeFileSync(join(dir, "refuse"), "")
      else rmSync(join(dir, "refuse"), { force: true })
    },
    headers: (ref = "canary"): string[] =>
      git(origin, "show", `${ref}:CHANGELOG.md`).match(/^## v.*$/gm) ?? [],
    merge: (head: string): string => {
      git(seed, "fetch", "-q", "origin")
      git(seed, "checkout", "-q", "-B", "main", "origin/main")
      git(seed, "merge", "-q", "--no-ff", head, "-m", "Merge pull request #1 from o/canary")
      git(seed, "push", "-q", "origin", "main")
      git(seed, "checkout", "-q", "canary")
      return git(seed, "rev-parse", "main")
    },
    origin,
    pages: (): string[] => readFileSync(released, "utf8").trim().split("\n"),
    push: (message: string, files: Record<string, string> = {}): string => {
      git(seed, "checkout", "-q", "canary")
      git(seed, "pull", "-q", "--ff-only", "origin", "canary")
      for (const [path, text] of Object.entries(files)) write(seed, path, text)
      git(seed, "add", "-A")
      git(seed, "commit", "-q", "--allow-empty", "-m", message)
      git(seed, "push", "-q", "origin", "canary")
      return git(seed, "rev-parse", "HEAD")
    },
    seed,
    seedPush: (message: string): string =>
      `git -C ${seed} checkout -q canary && git -C ${seed} pull -q --ff-only origin canary && git -C ${seed} commit -q --allow-empty -m "${message}" && PUSHER=harness git -C ${seed} push -q origin canary`,
    ship: (head: string, extra: Record<string, string> = {}): Run => {
      git(shipper, "fetch", "-q", "--tags", "--prune", "--prune-tags", "origin")
      git(shipper, "checkout", "-q", "-f", "--detach", "origin/main")
      return runStep(shipper, shipStep, { HEAD_SHA: head, ...extra })
    },
    show: (ref: string, path: string): string => git(origin, "show", `${ref}:${path}`),
    tag: (name: string): string | null => {
      const proc = Bun.spawnSync(
        ["git", "rev-parse", "-q", "--verify", `refs/tags/${name}^{commit}`],
        { cwd: origin, stdout: "pipe" },
      )
      return proc.exitCode === 0 ? proc.stdout.toString().trim() : null
    },
    version: (ref = "canary"): string =>
      JSON.parse(git(origin, "show", `${ref}:package.json`)).version,
  }
}
