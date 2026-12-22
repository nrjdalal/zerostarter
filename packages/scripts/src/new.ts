import { existsSync } from "node:fs"

import { join } from "pathe"

import { pkg } from "./new/package"
import { page } from "./new/page"
import { route } from "./new/route"

type Names = { camel: string; kebab: string; title: string }

export type Template = (names: Names) => {
  edits: {
    item: string
    path: string
    pattern: RegExp
    separator: string
    shared?: true
    skippable?: true
  }[]
  files: { path: string; text: string }[]
}

const TEMPLATES = new Map<string, Template>([
  ["package", pkg],
  ["page", page],
  ["route", route],
])

// WHY: the formatter sorts neither export lines nor a .route chain, so each edit places its item A to Z among the pattern's matches itself.
export const plan = async (template: string, name: string, root: string) => {
  const write = TEMPLATES.get(template)
  if (!write) {
    throw new Error(`unknown template ${template}, one of: ${[...TEMPLATES.keys()].join(", ")}`)
  }
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
    throw new Error(`${name} is not kebab-case: a-z and 0-9 words joined by single hyphens`)
  }
  const words = name.split("-")
  const { edits, files } = write({
    title: name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " "),
    camel: words
      .map((word, i) => (i ? word.charAt(0).toUpperCase() + word.slice(1) : word))
      .join(""),
    kebab: name,
  })
  // WHY: a fork takes no .tests folder, so a template's test would land in a suite that does not exist there.
  const created = files.filter(
    ({ path }) => !path.startsWith(".tests/") || existsSync(join(root, ".tests")),
  )
  for (const { path } of created) {
    if (await Bun.file(join(root, path)).exists()) throw new Error(`${path} already exists`)
  }
  const edited = new Map<string, string>()
  for (const { item, path, pattern, separator, shared, skippable } of edits) {
    // WHY: a skippable edit is a list a fork may not have, so it is left out where its file or anchor is missing, while any other edit refuses.
    if (skippable && !(await Bun.file(join(root, path)).exists())) continue
    const text = edited.get(path) ?? (await Bun.file(join(root, path)).text())
    const matches = [...text.matchAll(pattern)]
    const last = matches.at(-1)
    if (!last) {
      if (skippable) continue
      throw new Error(`${path} has no match for ${pattern}`)
    }
    if (matches.some((match) => match[0] === item)) {
      if (shared) continue
      throw new Error(`${path} already has ${item}`)
    }
    const next = matches.find((match) => match[0] > item)
    const at = next ? next.index : last.index + last[0].length
    edited.set(
      path,
      next
        ? text.slice(0, at) + item + separator + text.slice(at)
        : text.slice(0, at) + separator + item + text.slice(at),
    )
  }
  return [...created, ...[...edited].map(([path, text]) => ({ path, text }))]
}

if (import.meta.main) {
  const [template = "", name = ""] = process.argv.slice(2)
  const root = process.cwd()
  try {
    const writes = await plan(template, name, root)
    for (const { path, text } of writes) await Bun.write(join(root, path), text)
    await Bun.$`bun fmt ${writes.map(({ path }) => path)}`.cwd(root).quiet()
    for (const { path } of writes) console.log(path)
    const sync = await Bun.$`bun run sync`.cwd(root).nothrow().quiet()
    if (sync.exitCode) throw new Error(`bun run sync failed:\n${sync.stdout}${sync.stderr}`)
  } catch (error) {
    console.error(
      `bun run new ${template} ${name}: ${error instanceof Error ? error.message : error}`,
    )
    process.exit(1)
  }
}
