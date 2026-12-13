const CHANGELOG_PATH = "CHANGELOG.md"

const githubGet = async <T>(token: string, path: string): Promise<T> => {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "changelog-manager",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  })
  if (!response.ok) throw new Error(`GET ${path}: ${response.status}`)
  return (await response.json()) as T
}

const extractEmailAndUsername = (
  contributorLine: string,
): {
  email: string | null
  username: string | null
} => {
  const content = contributorLine.replace(/^-\s+/, "").trim()

  const markdownLinkMatch = content.match(/\(\[@(\w+)\]\(https?:\/\/github\.com\/[\w-]+\/?\)\)/)
  if (markdownLinkMatch) {
    return { email: null, username: markdownLinkMatch[1] }
  }

  const emailMatch = content.match(/<([^>]+)>/)
  if (emailMatch) {
    const email = emailMatch[1]
    const githubEmailMatch = email.match(/^(\d+\+)?(\w+)@users\.noreply\.github\.com$/)
    if (githubEmailMatch) {
      return { email: null, username: githubEmailMatch[2] }
    }
    return { email, username: null }
  }

  const directMatch = content.match(/@(\w+)/)
  if (directMatch) {
    return { email: null, username: directMatch[1] }
  }

  return { email: null, username: null }
}

export const findUsernameByEmail = async (
  token: string,
  email: string,
  repoOwner: string,
  repoName: string,
): Promise<string | null> => {
  try {
    const commits = await githubGet<{ author: { login: string } | null }[]>(
      token,
      `/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/commits?author=${encodeURIComponent(email)}&per_page=1`,
    )
    return commits[0]?.author?.login ?? null
  } catch {
    return null
  }
}

export const getFullNameByUsername = async (
  token: string,
  username: string,
): Promise<string | null> => {
  try {
    const user = await githubGet<{ name: string | null }>(
      token,
      `/users/${encodeURIComponent(username)}`,
    )
    return user.name
  } catch {
    return null
  }
}

const updateCompareLinks = (lines: string[], repoOwner: string, repoName: string): void => {
  const versionSections: number[] = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().match(/^## v\d+\.\d+\.\d+/)) {
      versionSections.push(i)
    }
  }

  for (let i = 0; i < versionSections.length; i++) {
    const versionSectionIndex = versionSections[i]
    const currentVersionMatch = lines[versionSectionIndex].trim().match(/^## (v\d+\.\d+\.\d+)/)
    if (!currentVersionMatch) continue

    const currentVersion = currentVersionMatch[1]
    const compareLineIndex = versionSectionIndex + 2

    if (compareLineIndex >= lines.length) continue

    const compareLine = lines[compareLineIndex].trim()
    const compareMatch = compareLine.match(
      /\[compare changes\]\(https:\/\/github\.com\/[\w-]+\/[\w-]+\/compare\/([\da-f]+)\.\.\.([\w.-]+)\)/,
    )

    if (!compareMatch) continue

    if (i + 1 < versionSections.length) {
      const nextVersionSectionIndex = versionSections[i + 1]
      const prevVersionMatch = lines[nextVersionSectionIndex].trim().match(/^## (v\d+\.\d+\.\d+)/)
      if (prevVersionMatch) {
        const prevVersion = prevVersionMatch[1]
        const newCompareLink = `[compare changes](https://github.com/${repoOwner}/${repoName}/compare/${prevVersion}...${currentVersion})`
        lines[compareLineIndex] = newCompareLink
      }
    }
  }
}

type Commit = { body: string; sha: string; subject: string }

const readCommits = (): Commit[] => {
  const proc = Bun.spawnSync(["git", "log", "--format=%H%x1f%s%x1f%b%x1e"], {
    stderr: "pipe",
    stdout: "pipe",
  })
  if (proc.exitCode !== 0) throw new Error(`git log failed: ${proc.stderr.toString().trim()}`)
  return proc.stdout
    .toString()
    .split("\x1e")
    .filter((record) => record.trim())
    .map((record) => {
      const [sha, subject, body] = record.trim().split("\x1f")
      return { body, sha, subject }
    })
}

// WHY: changelogen links every PR a subject names, in order, so a squash revert lists the PR its quoted title names first and its own PR last
const lastPull = (text: string, pattern: RegExp): string | undefined =>
  [...text.matchAll(pattern)].at(-1)?.[1]

const PULL = /\([ a-z]*#(\d+)\s*\)/g

const lineOf = (
  lines: string[],
  start: number,
  end: number,
  commit: Commit,
  taken: Set<number>,
): number => {
  const pull = lastPull(commit.subject, PULL)
  for (let i = start; i < end; i++) {
    if (!lines[i].startsWith("- ") || taken.has(i)) continue
    if (pull) {
      if (lastPull(lines[i], /\/pull\/(\d+)\)/g) === pull) return i
      continue
    }
    const hash = lines[i].match(/\/commit\/([\da-f]+)\)/)?.[1]
    if (hash && commit.sha.startsWith(hash)) return i
  }
  return -1
}

const dropRevertedPairs = (lines: string[], commits: Commit[]): void => {
  const start = lines.findIndex((line) => /^## v\d+\.\d+\.\d+/.test(line.trim()))
  if (start === -1) return
  const next = lines.findIndex((line, i) => i > start && line.trim().startsWith("## "))
  const end = next === -1 ? lines.length : next
  // WHY: commits run newest first, so a pr number a later revert's subject repeats maps to the oldest commit, the change itself
  const byPull = new Map(
    commits.flatMap((commit) => {
      const pull = lastPull(commit.subject, PULL)
      return pull ? [[pull, commit] as const] : []
    }),
  )
  const reverted = new Set<string>()
  const dropped = new Set<number>()
  for (const commit of commits) {
    if (!/^revert\b/i.test(commit.subject) || reverted.has(commit.sha)) continue
    // WHY: changelogen has no revert type, so a revert-type commit has no line of its own to drop
    const listed = !/^revert(\(.+\))?!?: /i.test(commit.subject)
    // WHY: a revert names its targets by sha in its body ("This reverts commit <sha>", "Reverts <sha>" or a "- <sha>" list line), else by the one pr its subject names beside its own
    const shas = [
      ...commit.body.matchAll(/(?:\breverts?(?: commit)? |^[-*] )([\da-f]{7,40})\b/gim),
    ].map(([, short]) => commits.find((each) => each.sha.startsWith(short)))
    const own = lastPull(commit.subject, PULL)
    const named = [...commit.subject.matchAll(/#(\d+)/g)].flatMap(([, pull]) =>
      pull === own ? [] : [pull],
    )
    const targets =
      shas.length > 0 ? shas : !listed && named.length === 1 ? [byPull.get(named[0])] : []
    let revertLine = -1
    let shipped = false
    for (const target of targets) {
      if (!target) {
        shipped = true
        continue
      }
      reverted.add(target.sha)
      // WHY: a revert with no pr of its own renders with only its target's pr, so the target takes the first such line and the revert needs one with other text
      const targetLine = lineOf(lines, start, end, target, dropped)
      const twins = lines.flatMap((line, i) => (line === lines[targetLine] ? [i] : []))
      if (listed && revertLine === -1 && targetLine !== -1)
        revertLine = lineOf(lines, start, end, commit, new Set([...dropped, ...twins]))
      if (targetLine === -1 || (listed && revertLine === -1)) {
        shipped = true
        continue
      }
      dropped.add(targetLine)
      if (listed) dropped.add(revertLine)
    }
    // WHY: a revert that also undoes a change outside this window, one an earlier version shipped or one the history lacks, still changes something, so its own line stays
    if (shipped) dropped.delete(revertLine)
  }
  if (dropped.size === 0) return
  // WHY: changelogen writes a breaking change's line again under its breaking changes heading
  const droppedLines = new Set([...dropped].map((i) => lines[i]))
  const kept = lines.slice(start, end).filter((line) => !droppedLines.has(line))
  const filled = kept.filter((line, i) => {
    if (!/^#{3,4} /.test(line)) return true
    const rest = kept.slice(i + 1)
    const heading = rest.findIndex((after) => after.startsWith("#"))
    return rest
      .slice(0, heading === -1 ? undefined : heading)
      .some((after) => after.startsWith("- "))
  })
  lines.splice(
    start,
    end - start,
    ...filled.filter((line, i) => line.trim() || filled[i - 1]?.trim()),
  )
}

export const processChangelog = async () => {
  const [repoOwner, repoName] = process.env.GITHUB_REPOSITORY!.split("/")

  const content = await Bun.file(CHANGELOG_PATH).text()
  const lines = content.split("\n")

  dropRevertedPairs(lines, readCommits())
  updateCompareLinks(lines, repoOwner, repoName)

  const token = process.env.GITHUB_TOKEN
  if (!token) {
    await Bun.write(CHANGELOG_PATH, lines.join("\n"))
    return
  }

  const firstContributorSection = lines.findIndex((line) => line.trim() === "### ❤️ Contributors")

  if (firstContributorSection === -1) {
    console.log("No contributors section found")
    return
  }

  // one request at a time, as GitHub's REST best practices ask, to stay clear of secondary rate limits
  for (let i = firstContributorSection + 1; i < lines.length; i++) {
    const entry = lines[i].trim()
    if (entry.startsWith("##")) {
      break
    }
    if (!entry.startsWith("- ")) continue

    const nameMatch = entry.match(/^-\s+(.+?)(?:\s+[@<]|$)/)
    const fallbackName = nameMatch ? nameMatch[1].trim() : ""

    const { email, username: extractedUsername } = extractEmailAndUsername(entry)

    let username = extractedUsername
    if (!username && email) {
      username = await findUsernameByEmail(token, email, repoOwner, repoName)
    }

    if (username) {
      const fullName = await getFullNameByUsername(token, username)
      lines[i] = `- ${fullName || fallbackName} @${username}`
    } else {
      lines[i] = entry
    }
  }

  await Bun.write(CHANGELOG_PATH, lines.join("\n"))
}

if (import.meta.main) processChangelog()
