import { readFileSync, readdirSync } from "node:fs"

import { join } from "pathe"

import { lf, syncFiles } from "./lib/generated"

// WHY: writes turbo.json's env lists from the slices under packages/env/src, and checks that .env.example and the env docs table name every key. Those two hold hand copy, so a missing line or row fails in write mode too. --check writes nothing and exits 1 on any drift. The docs table is starter-only, so a fork (no .gitpickignore) without it skips that one check. Runs from the repo root (cwd).

const DOCS = "web/next/content/docs/manage/environment.mdx"
const EXAMPLE = ".env.example"
// WHY: turbo.json lists HOST under globalPassThroughEnv, so it never joins globalEnv.
const PASS_THROUGH = new Set(["HOST"])
// WHY: each is valid but left out of .env.example on purpose, since it has a working default or is wired for you.
const EXAMPLE_OMITTED = new Set(["HONO_PORT", "HONO_WEB_URL", "HOST", "INTERNAL_API_URL"])
// WHY: GIT_SHA is read outside the slices, so only the docs table lists it.
const DOCS_ONLY = new Set(["GIT_SHA"])
// WHY: derived from NODE_ENV in web-next and never set, so it is in no mirror.
const DERIVED = new Set(["NEXT_PUBLIC_NODE_ENV"])

type Keys = { client: string[]; server: string[] }

const blockKeys = (source: string, name: "client" | "server"): string[] => {
  const block = source.match(new RegExp(`^ {2}${name}: \\{\\n([\\s\\S]*?)^ {2}\\}`, "m"))?.[1] ?? ""
  return [...block.matchAll(/^ {4}([A-Z][A-Z0-9_]*)\b/gm)].map((m) => m[1]!)
}

export const envKeys = (root: string): Keys => {
  const server = new Set<string>(["NODE_ENV"])
  const client = new Set<string>()
  const dir = join(root, "packages/env/src")
  for (const file of readdirSync(dir, { recursive: true }).map(String)) {
    if (!file.endsWith(".ts")) continue
    const source = lf(readFileSync(join(dir, file), "utf8"))
    for (const key of blockKeys(source, "server")) server.add(key)
    for (const key of blockKeys(source, "client")) if (!DERIVED.has(key)) client.add(key)
  }
  return { client: [...client].sort(), server: [...server].sort() }
}

const list = (keys: string[]) => keys.map((key) => `    "${key}"`).join(",\n")

export const turboWant = (turbo: string, keys: Keys): string => {
  const re =
    /(\/\/ Server variables\n)[\s\S]*?(\n {4}\/\/ Client variables\n)[\s\S]*?(\n {2}\],\n {2}"globalPassThroughEnv")/
  const text = lf(turbo)
  if (!re.test(text)) throw new Error("turbo.json lost its Server and Client variables lists")
  const server = keys.server.filter((key) => !PASS_THROUGH.has(key))
  return text.replace(
    re,
    (_, a: string, b: string, c: string) => `${a}${list(server)},${b}${list(keys.client)}${c}`,
  )
}

const docKeys = (docs: string): string[] => {
  const found: string[] = []
  for (const line of docs.split("\n")) {
    const cell = line.match(/^\| ((?:`[A-Z_0-9]+`(?: \/ )?)+) /)?.[1]
    if (!cell) continue
    const [first, ...rest] = cell.split(" / ").map((name) => name.replaceAll("`", ""))
    found.push(first!)
    for (const suffix of rest) found.push(first!.replace(/_[A-Z]+$/, "") + suffix)
  }
  return found
}

const exampleKeys = (example: string): string[] =>
  [...lf(example).matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]!)

export const envDrift = ({
  docs,
  example,
  keys,
}: {
  docs?: string
  example: string
  keys: string[]
}): string[] => {
  const drift: string[] = []
  const compare = (file: string, found: string[], expected: Set<string>, noun: string) => {
    for (const key of expected)
      if (!found.includes(key)) drift.push(`${file} has no ${noun} for ${key}`)
    for (const key of found)
      if (!expected.has(key))
        drift.push(`${file} has a ${noun} for ${key}, which no slice declares`)
  }
  const inExample = new Set(keys.filter((key) => !EXAMPLE_OMITTED.has(key)))
  compare(EXAMPLE, exampleKeys(example), inExample, "line")
  if (docs !== undefined) compare(DOCS, docKeys(docs), new Set([...keys, ...DOCS_ONLY]), "row")
  return drift
}

if (import.meta.main) {
  const root = process.cwd()
  const fork = !(await Bun.file(join(root, ".gitpickignore")).exists())
  const keys = envKeys(root)
  const turbo = await Bun.file(join(root, "turbo.json")).text()
  const drift = envDrift({
    docs:
      fork && !(await Bun.file(join(root, DOCS)).exists())
        ? undefined
        : await Bun.file(join(root, DOCS)).text(),
    example: await Bun.file(join(root, EXAMPLE)).text(),
    keys: [...keys.server, ...keys.client],
  })
  if (drift.length) console.error(drift.join("\n"))
  await syncFiles([{ path: join(root, "turbo.json"), want: turboWant(turbo, keys) }], {
    fix: "bun packages/scripts/src/sync-env.ts",
    message:
      "turbo.json's env lists differ from packages/env/src; run: bun packages/scripts/src/sync-env.ts",
  })
  if (drift.length) process.exit(1)
}
