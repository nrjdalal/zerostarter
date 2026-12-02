import { join } from "node:path"

import { processChangelog } from "./changelog-manager"
import { decideIn, writeVersion } from "./release-version"

const CHANGELOG = "CHANGELOG.md"
const HEADER = /^## (v\d+\.\d+\.\d+)/m

export const dropDrafts = (text: string, tagged: (tag: string) => boolean): string => {
  let rest = text
  for (let match = rest.match(HEADER); match && !tagged(match[1]); match = rest.match(HEADER)) {
    const start = match.index ?? 0
    const after = rest.slice(start + match[0].length)
    const next = after.search(/^## v/m)
    rest = rest.slice(0, start) + (next === -1 ? "" : after.slice(next))
  }
  return rest
}

export const hasEntry = (text: string): boolean => {
  const start = text.search(/^## v/m)
  if (start === -1) return false
  const after = text.slice(start + 1)
  const end = after.search(/^## v/m)
  const section = (end === -1 ? after : after.slice(0, end)).split("### ❤️ Contributors")[0]
  return /^- /m.test(section)
}

export const STALL_MS = 60_000

export const run = (cmd: string[], cwd: string, timeout = STALL_MS): void => {
  const proc = Bun.spawnSync(cmd, { cwd, stderr: "inherit", stdout: "pipe", timeout })
  process.stderr.write(proc.stdout)
  if (proc.exitedDueToTimeout) throw new Error(`${cmd.join(" ")} stalled past ${timeout} ms`)
  if (proc.exitCode !== 0) throw new Error(`${cmd.join(" ")} exited ${proc.exitCode}`)
}

const isTag = (root: string, tag: string): boolean =>
  Bun.spawnSync(["git", "rev-parse", "-q", "--verify", `refs/tags/${tag}`], { cwd: root })
    .exitCode === 0

export const draft = async (root: string): Promise<{ next: string; section: boolean }> => {
  const decision = await decideIn(root)
  if (decision.moved) await writeVersion(join(root, "package.json"), decision.next)
  const path = join(root, CHANGELOG)
  const before = (await Bun.file(path).exists()) ? await Bun.file(path).text() : null
  if (before !== null)
    await Bun.write(
      path,
      dropDrafts(before, (tag) => isTag(root, tag)),
    )
  const from = decision.tag === null ? [] : ["--from", decision.tag]
  run(["bunx", "changelogen", ...from, "-r", decision.next, "--output", CHANGELOG], root)
  run(["bun", "fmt", CHANGELOG], root)
  const log = console.log
  console.log = console.error
  try {
    await processChangelog()
  } finally {
    console.log = log
  }
  const section = hasEntry(await Bun.file(path).text())
  if (!section) {
    if (before === null) await Bun.file(path).delete()
    else await Bun.write(path, before)
  }
  return { next: decision.next, section }
}

if (import.meta.main) console.log(JSON.stringify(await draft(process.cwd())))
