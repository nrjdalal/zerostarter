import { expect, test } from "bun:test"

import { join } from "pathe"

import { git } from "./git"
import { root } from "./root"

const RETIRED = ["@biomejs/biome", "eslint", "lint-staged", "oxfmt", "prettier"]
const RETIRED_COMMAND =
  /(?<![\w./:-])(?:(?:@biomejs\/)?biome|eslint|lint-staged|oxfmt|prettier)(?![\w./:-])/
const RETIRED_CONFIG =
  /(?:^|\/)(?:\.(?:eslint|lintstaged|prettier)(?:rc|ignore)|(?:eslint|lint-staged|prettier)\.config\.|biome\.jsonc?$)/
const RETIRED_FIX = "take it out: bun fmt formats and oxlint lints"

const LINT_PARTS = ["lint:citations", "lint:comments", "lint:oxlint", "lint:sort"]

const ON_BUN = [
  { command: /\bchangelogen\b/, form: "bunx --bun changelogen" },
  { command: /\bnext typegen\b/, form: "bun --bun x next typegen" },
]

const ON_NODE = [
  { command: /\bauth generate\b/, why: "on Bun it drops .defaultNow() from the schema" },
  {
    command: /\bdrizzle-kit generate\b|\bdb:generate\b/,
    why: "on Bun the order of the tables follows the disk",
  },
  {
    command: /\bdrizzle-kit migrate\b|\bdb:migrate\b/,
    why: "its first run on Bun would be on the shared database; look again when Vercel offers Bun 1.5 and a preview can run it",
  },
  { command: /\bnext build\b/, why: "on Bun it gains under 1.2 times" },
]

const isManifest = (file: string) => /(?:^|\/)package\.json$/.test(file)
const isWorkflow = (file: string) => /^\.github\/workflows\/.+\.ya?ml$/.test(file)
const isScript = (file: string) => /^packages\/scripts\/src\/.+\.ts$/.test(file)

const commandsIn = (file: string, text: string): string[] => {
  if (isManifest(file)) return Object.values(JSON.parse(text).scripts ?? {})
  // WHY: a script starts a program from an array of words, so each array reads as the command it runs
  if (isScript(file))
    return Array.from(text.matchAll(/\[([^[\]]*)\]/g), ([, words = ""]) =>
      words.replace(/["'`,\s]+/g, " "),
    )
  if (isWorkflow(file) || file === "lefthook.yml")
    return text.split("\n").map((line) => line.replace(/(?:^|\s)#.*/, ""))
  return []
}

const drift = (files: Record<string, string>): string[] => {
  const found: string[] = []
  for (const [file, text] of Object.entries(files)) {
    if (RETIRED_CONFIG.test(file)) found.push(`${file}: a retired tool's config, ${RETIRED_FIX}`)
    if (isManifest(file)) {
      const manifest = JSON.parse(text)
      const fields = ["catalog", "dependencies", "devDependencies", "optionalDependencies"]
      for (const name of RETIRED)
        if (fields.some((field) => name in (manifest[field] ?? {})))
          found.push(`${file}: ${name} is a retired package, ${RETIRED_FIX}`)
    }
    for (const command of commandsIn(file, text).flatMap((line) => line.split(/&&|\|\||[;|]/))) {
      const report = (problem: string) => found.push(`${file}: "${command.trim()}" ${problem}`)
      if (RETIRED_COMMAND.test(command)) report(`starts a retired tool, ${RETIRED_FIX}`)
      for (const { command: step, form } of ON_BUN)
        if (step.test(command) && !command.includes(form)) report(`starts on Node, use ${form}`)
      for (const { command: step, why } of ON_NODE)
        if (step.test(command) && command.includes("--bun"))
          report(`must stay on Node, take --bun out: ${why}`)
      if (file === "lefthook.yml" && /(?<!bunx --bun )\boxlint\b/.test(command))
        report("starts on Node, use bunx --bun oxlint")
      if (isWorkflow(file) && /(?<![\w:-])oxlint\b|\bbun (?:--\S+ )*lint\b/.test(command))
        report("lints on its own, use bun run lint")
    }
  }
  const { scripts } = JSON.parse(files["package.json"] ?? "{}")
  for (const word of ["--parallel", ...LINT_PARTS])
    if (!scripts.lint.split(" ").includes(word))
      found.push(`package.json: the lint script lost ${word}, put it back`)
  return found
}

const files: Record<string, string> = {}
for (const file of git(root, "ls-files", "-z").split("\0").filter(Boolean)) {
  const read = isManifest(file) || isWorkflow(file) || isScript(file) || file === "lefthook.yml"
  files[file] = read ? await Bun.file(join(root, file)).text() : ""
}

test("no retired tool is back, and each step starts on the runtime it was measured on", () => {
  expect(drift(files)).toEqual([])
})

const AUTH = "packages/scripts/src/sync-auth-schema.ts"
const CHECK = ".github/workflows/auto-check-build.yml"
const SHIP = ".github/workflows/auto-release.yml"
const WEB = "web/next/package.json"

test.each([
  [
    WEB,
    '"devDependencies": {',
    '"devDependencies": { "eslint": "",',
    "eslint is a retired package",
  ],
  ["package.json", '"catalog": {', '"catalog": { "prettier": "",', "prettier is a retired package"],
  [".prettierrc.json", "", "{}", "a retired tool's config"],
  ["package.json", '"bun fmt"', '"oxfmt"', "starts a retired tool"],
  ["lefthook.yml", "bun fmt --staged", "bunx lint-staged", "starts a retired tool"],
  [SHIP, "bun fmt CHANGELOG.md", "bunx prettier CHANGELOG.md", "starts a retired tool"],
  [AUTH, '["bun", "fmt",', '["bunx", "oxfmt",', "starts a retired tool"],
  ["package.json", "bun run --parallel", "bun run --sequential", "lost --parallel"],
  ["package.json", " lint:comments ", " ", "lost lint:comments"],
  ["lefthook.yml", "bunx --bun oxlint", "bunx oxlint", "use bunx --bun oxlint"],
  [WEB, "bun --bun x next typegen", "bun x next typegen", "use bun --bun x next typegen"],
  [SHIP, "bunx --bun changelogen", "bunx changelogen", "use bunx --bun changelogen"],
  [WEB, "&& next build", "&& bun --bun next build", "gains under 1.2 times"],
  ["package.json", "drizzle-kit migrate", "--bun drizzle-kit migrate", "the shared database"],
  ["package.json", "drizzle-kit generate", "--bun drizzle-kit generate", "follows the disk"],
  [AUTH, '["bunx", "auth"', '["bunx", "--bun", "auth"', "drops .defaultNow()"],
  [CHECK, "bun run lint", "bun lint --no-script", "use bun run lint"],
])("fails when %s turns %p into %p", (file, from, to, says) => {
  const before = files[file] ?? ""
  expect(before).toContain(from)
  const found = drift({ ...files, [file]: before.replace(from, () => to) })
  expect(found).toHaveLength(1)
  expect(found[0]).toStartWith(`${file}: `)
  expect(found[0]).toContain(says)
})
