import { existsSync } from "node:fs"

import { join } from "pathe"

import { dataTable } from "./new/data-table"
import { pkg } from "./new/package"
import { page } from "./new/page"
import { route } from "./new/route"

type Input = { camel: string; kebab: string; root: string; title: string }

export type Output = {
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

export type Template = (input: Input) => Output | Promise<Output>

const TEMPLATES = new Map<string, Template>([
  ["data-table", dataTable],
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
  const { edits, files } = await write({
    title: name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " "),
    camel: words
      .map((word, i) => (i ? word.charAt(0).toUpperCase() + word.slice(1) : word))
      .join(""),
    kebab: name,
    root,
  })
  // WHY: a project may have deleted its .tests, or lack the stack helper that each end-to-end test imports, so a test that cannot run there is left out.
  const created = files.filter(({ path }) => {
    const needs = path.endsWith(".e2e.test.ts") ? ".tests/stack.ts" : ".tests"
    if (!path.startsWith(".tests/") || existsSync(join(root, needs))) return true
    console.log(`skipped ${path}: this project has no ${needs}`)
    return false
  })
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
  const written: string[] = []
  try {
    const writes = await plan(template, name, root)
    for (const { path, text } of writes) {
      await Bun.write(join(root, path), text)
      written.push(path)
    }
    // WHY: a table's columns come in its schema's order, and lint holds an object's keys to its own; an error it cannot fix is left for bun run lint to report.
    await Bun.$`bunx --bun oxlint --fix ${written}`.cwd(root).quiet().nothrow()
    await Bun.$`bun fmt ${written}`.cwd(root).quiet()
    // WHY: after a template only sync:config has anything to write, and the full sync spends 2 s on the auth schema.
    await Bun.$`bun run sync:config`.cwd(root).quiet()
    for (const path of written) console.log(path)
  } catch (error) {
    console.error(
      `bun run new ${template} ${name}: ${error instanceof Error ? error.message : error}`,
    )
    if (error instanceof Bun.$.ShellError) console.error(`${error.stdout}${error.stderr}`)
    if (written.length) {
      console.error(
        `These files are already written. Before the next run, delete each new one and restore each edited one:\n${written.join("\n")}`,
      )
    }
    process.exit(1)
  }
}
