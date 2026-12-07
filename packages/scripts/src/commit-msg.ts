// The commit-msg hook. Copied from @commitlint/config-conventional 21.3.0: its rules, read with commitlint's own parser settings (MIT, Copyright (c) 2016 - present Mario Nebl); listed in packages/scripts/src/pins.json
const TYPES = [
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "refactor",
  "revert",
  "style",
  "test",
]
const MAX = 100
const URL = /\bhttps?:\/\/\S+/
const TRAILER_EMAIL = /^[\w-]+:\s.*<[^<>\s@]+@[^<>\s@]+>\s*$/
const SCISSOR = "------------------------ >8 ------------------------"
const NOTE = /^(?:\*\s+)?(BREAKING CHANGE|BREAKING-CHANGE):\s*(.*)/i
const FOOTER_TOKEN = /^(?:BREAKING CHANGE|[\w-]+)(?::\s+|\s+(?:#)).+/i
const SEMVER =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][a-zA-Z0-9-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][a-zA-Z0-9-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/

// Copied from @commitlint/is-ignored 21.3.0: commitlint's default ignores for merges, reverts, fixups and a bare version (MIT); listed in packages/scripts/src/pins.json
const IGNORES: ((message: string) => boolean)[] = [
  (m) => /^((Merge pull request)|(Merge (.*?) into (.*?)|(Merge branch (.*?)))(?:\r?\n|$))/.test(m),
  (m) => /^(Merge tag (.*?))(?:\r?\n|$)/.test(m),
  (m) => /^(R|r)evert (.*)/.test(m),
  (m) => /^(R|r)eapply (.*)/.test(m),
  (m) => /^(amend|fixup|squash)!/.test(m),
  (m) => {
    const version = (m.split("\n")[0] ?? "")
      .replace(/^chore(\([^)]+\))?:/, "")
      .replace(/\[(skip|ci)(-|\s)(ci|skip)\]/i, "")
      .replace(/\((skip|ci)(-|\s)(ci|skip)\)/i, "")
      .trim()
    const parts = version.match(SEMVER)
    return (
      version.length <= 256 &&
      !!parts &&
      parts.slice(1, 4).every((n) => +n! <= Number.MAX_SAFE_INTEGER)
    )
  },
  (m) => /^(Merged (.*?)(in|into) (.*)|Merged PR (.*): (.*))/.test(m),
  (m) => /^Merge remote-tracking branch(\s*)(.*)/.test(m),
  (m) => /^Automatic merge(.*)/.test(m),
  (m) => /^Auto-merged (.*?) into (.*)/.test(m),
]

function headerParts(header: string | null, unicode = false) {
  const type = unicode ? "[\\p{L}\\p{M}\\p{N}_]*" : "\\w*"
  const flags = unicode ? "u" : ""
  return (
    header?.match(new RegExp(`^(${type})(?:\\((.*)\\))?!: (.*)$`, flags)) ??
    header?.match(new RegExp(`^(${type})(?:\\((.*)\\))?!?: (.*)$`, flags))
  )
}
function trimNewLines(s: string) {
  return s.replace(/^[\r\n]+|[\r\n]+$/g, "")
}
function append(src: string | null, line: string) {
  return src ? `${src}\n${line}` : line
}
function fits(text: string) {
  return text
    .split(/\r?\n/)
    .every((line) => URL.test(line) || TRAILER_EMAIL.test(line) || line.length <= MAX)
}

export type Verdict = { errors: string[]; warnings: string[] }

// Pure: the rules' verdict on one message, comment lines read by commentChar as git's core.commentChar sets them
export function lint(message: string, commentChar = "#"): Verdict {
  const errors: string[] = []
  const warnings: string[] = []
  if (!message.trim() || IGNORES.some((ignored) => ignored(message.trimEnd())))
    return { errors, warnings }
  const raw = trimNewLines(message).split(/\r?\n/)
  const cut = raw.indexOf(`${commentChar} ${SCISSOR}`)
  const lines = (cut === -1 ? raw : raw.slice(0, cut)).filter(
    (line) => !line.startsWith(commentChar) && !/^\s*gpg:/.test(line),
  )
  const header = lines[0] || null
  let body: string | null = null
  let footer: string | null = null
  let i = 1
  // the parser's notes: a BREAKING CHANGE line takes the lines after it into the footer, up to the next footer token
  function notes(): boolean {
    if (i >= lines.length || !NOTE.test(lines[i]!)) return false
    footer = append(footer, lines[i++]!)
    while (i < lines.length) {
      if (notes()) return true
      const token = FOOTER_TOKEN.test(lines[i]!)
      footer = append(footer, lines[i++]!)
      if (token) break
    }
    return true
  }
  let isBody = true
  while (i < lines.length) {
    if (notes()) isBody = false
    if (i >= lines.length) break
    const stillBody = !FOOTER_TOKEN.test(lines[i]!) && isBody
    if (stillBody) body = append(body, lines[i]!)
    else footer = append(footer, lines[i]!)
    i++
    if (!stillBody) isBody = false
  }
  body = body && trimNewLines(body)
  footer = footer && trimNewLines(footer)
  if (header === null && body === null && footer === null) return { errors, warnings }
  const toLines = message.split(/\r?\n/)
  if (body && toLines[1] !== "")
    warnings.push("body must have leading blank line [body-leading-blank]")
  if (footer) {
    const at = toLines.indexOf(footer.split(/\r?\n/)[0]!)
    if (toLines.slice(at - 1)[0] !== "")
      warnings.push("footer must have leading blank line [footer-leading-blank]")
  }
  if (body && !fits(body))
    errors.push(`body's lines must not be longer than ${MAX} characters [body-max-line-length]`)
  if (footer && !fits(footer))
    errors.push(`footer's lines must not be longer than ${MAX} characters [footer-max-line-length]`)
  if (header === null || header.length > MAX)
    errors.push(
      `header must not be longer than ${MAX} characters, current length is ${header?.length} [header-max-length]`,
    )
  if (header && header.trim() !== header)
    errors.push("header must not be surrounded by whitespace [header-trim]")
  if (header && /^BREAKING[ -]CHANGE:/.test(header))
    errors.push(
      "header must not start with BREAKING CHANGE; mark breaking changes with ! after the type or a BREAKING CHANGE footer [header-breaking-change]",
    )
  // WHY: commitlint 21.3.0's parser reads a non-ASCII header no ASCII type matched again, with a type of any script.
  const parts =
    headerParts(header) ?? (/\P{ASCII}/u.test(header ?? "") ? headerParts(header, true) : undefined)
  const type = parts?.[1] || null
  const subject = parts?.[3] || null
  if (subject && /^[\p{Ll}\p{Lu}\p{Lt}]/iu.test(subject.trimStart())) {
    const text = subject
      .replace(/`.*?`|".*?"|(?<![\p{L}\p{M}\p{N}])'.*?'(?![\p{L}\p{M}\p{N}])/gu, "")
      .trim()
    if (text.substring(0, 1).toUpperCase() + text.substring(1) === text)
      errors.push(
        "subject must not be sentence-case, start-case, pascal-case, upper-case [subject-case]",
      )
  }
  if (!subject) errors.push("subject may not be empty [subject-empty]")
  const colon = header?.indexOf(":") || 0
  if (
    !(colon > 0 && colon === header!.length - 1) &&
    header?.endsWith(".") &&
    !header.endsWith("...")
  )
    errors.push("subject may not end with full stop [subject-full-stop]")
  if (type && !/^\d/.test(type) && type.toLowerCase() !== type)
    errors.push("type must be lower-case [type-case]")
  if (!type) errors.push("type may not be empty [type-empty]")
  if (type && !TYPES.includes(type))
    errors.push(`type must be one of [${TYPES.join(", ")}] [type-enum]`)
  return { errors, warnings }
}

if (import.meta.main) {
  const file = Bun.argv[2]
  if (!file) {
    console.error("usage: bun packages/scripts/src/commit-msg.ts <commit message file>")
    process.exit(1)
  }
  const git = Bun.spawnSync(["git", "config", "core.commentChar"], { stderr: "ignore" })
  const commentChar = git.stdout.toString().trim() || "#"
  const message = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await Bun.file(file).bytes())
  const { errors, warnings } = lint(message, commentChar)
  for (const line of [...errors.map((e) => `✖   ${e}`), ...warnings.map((w) => `⚠   ${w}`)])
    console.error(line)
  if (errors.length) {
    console.error(`\n✖   found ${errors.length} problems, ${warnings.length} warnings`)
    process.exit(1)
  }
}
