import { expect, test } from "bun:test"

import { join } from "pathe"

import { parseForkLayout } from "../packages/cli/src/fork-layout"
import { git } from "./git"
import { root } from "./root"

const RETIRED = ["@biomejs/biome", "eslint", "lint-staged", "oxfmt", "prettier"]
const RETIRED_COMMAND =
  /(?:(?<![\w./:-])|\.bin\/)(?:(?:@biomejs\/)?biome|eslint|lint-staged|oxfmt|prettier)(?![\w./:-])/
const RETIRED_CONFIG =
  /(?:^|\/)(?:\.(?:eslint|lintstaged|prettier)(?:rc|ignore)|(?:eslint|lint-staged|prettier)\.config\.|biome\.jsonc?$)/
const RETIRED_FIX = "take it out: bun fmt formats and oxlint lints"

const OXLINT = /(?<![\w:-])oxlint(?![\w.-])/
const LINT_ALONE = /\bbun (?:--\S+ )*(?:lint\b|run (?:--\S+ )*lint:)/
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

const TRACKED =
  /(?:^|\/)package\.json$|^lefthook\.yml$|^\.github\/workflows\/.+\.ya?ml$|^packages\/scripts\/src\/.+\.ts$/

const runsIn = (node: unknown): string[] =>
  typeof node === "object" && node
    ? Object.entries(node).flatMap(([key, value]) =>
        key === "run" && typeof value === "string"
          ? value.replace(/\\\n\s*/g, "").split("\n")
          : runsIn(value),
      )
    : []

const drift = (files: Record<string, string>): string[] => {
  const found: string[] = []
  for (const [file, text] of Object.entries(files)) {
    if (RETIRED_CONFIG.test(file)) found.push(`${file}: a retired tool's config, ${RETIRED_FIX}`)
    const isWorkflow = file.startsWith(".github/workflows/")
    let commands: string[] = []
    if (/(?:^|\/)package\.json$/.test(file)) {
      const manifest = JSON.parse(text)
      commands = Object.values(manifest.scripts ?? {})
      const fields = [
        manifest,
        manifest.catalog,
        manifest.dependencies,
        manifest.devDependencies,
        manifest.optionalDependencies,
        manifest.peerDependencies,
      ]
      for (const name of RETIRED)
        if (fields.some((field) => field && name in field))
          found.push(`${file}: ${name} is retired, ${RETIRED_FIX}`)
    } else if (isWorkflow || file === "lefthook.yml")
      commands = runsIn(Bun.YAML.parse(text)).map((line) => line.replace(/(?:^|\s)#.*/, ""))
    // WHY: a script starts a program from an array that opens on bun, bunx or npx, or from a $`...` template
    else
      commands = Array.from(
        text.matchAll(/\[\s*["'](?:bunx?|npx)["'][^[\]]*\]|\$`[^`]*`/g),
        ([start]) => start.replace(/^\$|[[\]"'`,\s]+/g, " "),
      )
    for (const command of commands.flatMap((line) => line.split(/&&|\|\||[;|]/))) {
      if (/^\s*echo\b/.test(command)) continue
      const report = (problem: string) => found.push(`${file}: "${command.trim()}" ${problem}`)
      const onBun = command.includes("--bun")
      if (RETIRED_COMMAND.test(command)) report(`starts a retired tool, ${RETIRED_FIX}`)
      for (const { command: step, form } of ON_BUN)
        if (step.test(command) && !onBun) report(`starts on Node, use ${form}`)
      for (const { command: step, why } of ON_NODE)
        if (step.test(command) && onBun) report(`must stay on Node, take --bun out: ${why}`)
      if (file === "lefthook.yml" && OXLINT.test(command) && !onBun)
        report("starts on Node, use bunx --bun oxlint")
      if (isWorkflow && (OXLINT.test(command) || LINT_ALONE.test(command)))
        report("lints on its own, use bun run lint")
    }
  }
  const words = JSON.parse(files["package.json"] ?? "{}").scripts?.lint?.split(" ") ?? []
  for (const word of ["--parallel", ...LINT_PARTS])
    if (!words.includes(word)) found.push(`package.json: the lint script lost ${word}, put it back`)
  return found
}

const files: Record<string, string> = {}
for (const file of git(root, "ls-files", "-z").split("\0").filter(Boolean))
  files[file] = TRACKED.test(file) ? await Bun.file(join(root, file)).text() : ""

test("no retired tool is back, and each step starts on the runtime it was measured on", () => {
  expect(drift(files)).toEqual([])
})

test("a script or workflow a project takes names nothing that stays in the starter", async () => {
  const { excludes } = parseForkLayout(await Bun.file(join(root, ".gitpickignore")).text())
  const naming = Object.keys(files).filter(
    (file) =>
      /\.gitpickignore|packages\/cli/.test(files[file]!) &&
      !excludes.some((path) => file.startsWith(path)),
  )
  // WHY: turbo exits 1 on a filter for a folder that is not there, so build-sizes.ts has to ask
  expect(naming).toEqual(["packages/scripts/src/build-sizes.ts"])
})

const AUTH = "packages/scripts/src/sync-auth-schema.ts"
const CHECK = ".github/workflows/auto-check-build.yml"
const DEPLOY = "packages/scripts/src/migrate-on-deploy.ts"
const SHIP = ".github/workflows/auto-release.yml"
const WEB = "web/next/package.json"

test.each([
  [WEB, '"devDependencies": {', '"devDependencies": { "eslint": "",', "eslint is retired"],
  ["package.json", '"catalog": {', '"catalog": { "prettier": "",', "prettier is retired"],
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
  [DEPLOY, "bun run db:migrate", "bun run --bun db:migrate", "the shared database"],
  ["package.json", "drizzle-kit generate", "--bun drizzle-kit generate", "follows the disk"],
  [AUTH, '["bunx", "auth"', '["bunx", "--bun", "auth"', "drops .defaultNow()"],
  [CHECK, "bun run lint", "bun lint --no-script", "use bun run lint"],
  [CHECK, "bun run lint", "bun run lint:oxlint", "use bun run lint"],
])("fails when %s turns %p into %p", (file, from, to, says) => {
  const before = files[file] ?? ""
  expect(before).toContain(from)
  const found = drift({ ...files, [file]: before.replace(from, () => to) })
  expect(found).toHaveLength(1)
  expect(found[0]).toStartWith(`${file}: `)
  expect(found[0]).toContain(says)
})
