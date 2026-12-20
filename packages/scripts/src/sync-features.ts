import { join } from "pathe"

import { FEATURES } from "../../config/src/features"
import { formatText, replaceRegion, syncFiles } from "./lib/generated"

// WHY: writes site.ts's features keys and the features docs regions from the FEATURES table in packages/config/src/features.ts; --check writes nothing and exits 1 on drift. Runs from the repo root (cwd).

type Entry = { forkDefault: boolean; key: string; name: string; off: string; surface: string }

const SITE = "packages/config/src/site.ts"
const FEATURES_DOC = "web/next/content/docs/manage/features.mdx"
const CLI_DOC = "web/next/content/docs/getting-started/cli.mdx"
const README = "README.md"

const join_ = (items: string[]) => new Intl.ListFormat("en-US").format(items)
const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const code = (items: string[]) => items.map((item) => `\`${item}\``)

export const renderList = (entries: readonly Entry[]): string =>
  join_(entries.map((entry) => entry.name))

export const renderCode = (values: Record<string, boolean>): string =>
  `\`\`\`ts\nexport const features: Record<FeatureKey, boolean> = {\n${Object.keys(values)
    .map((key) => `  ${key}: ${values[key]},`)
    .join("\n")}\n}\n\`\`\``

export const renderTable = (entries: readonly Entry[]): string =>
  [
    "| Flag | Surface | Off means | Fork default |",
    "| --- | --- | --- | --- |",
    ...entries.map(
      (e) => `| \`${e.key}\` | ${e.surface} | ${e.off} | ${e.forkDefault ? "On" : "Off"} |`,
    ),
  ].join("\n")

export const renderFlags = (entries: readonly Entry[]): string => {
  const flags = join_(code(entries.map((e) => `--${kebab(e.key)}`)))
  const off = entries.filter((e) => !e.forkDefault).map((e) => e.key)
  const defaults = off.length
    ? `All are on by default except ${join_(code(off))}`
    : "All are on by default"
  return `The feature flags are ${flags}. ${defaults}; each gates a surface that a fork can drop (see [Features](/docs/manage/features)). Passing any feature flag skips the interactive picker.`
}

const siteRe = /(export const features: Record<FeatureKey, boolean> = \{\n)([\s\S]*?)(\n\})/

export const siteValues = (site: string): Record<string, boolean> => {
  const block = site.match(siteRe)?.[2] ?? ""
  return Object.fromEntries(
    [...block.matchAll(/(\w+): (true|false),/g)].map((m) => [m[1]!, m[2] === "true"]),
  )
}

export const siteWant = (site: string, keys: string[]): string => {
  if (!siteRe.test(site)) throw new Error("site.ts lost its features export")
  const have = siteValues(site)
  const body = keys.map((key) => `  ${key}: ${have[key] ?? true},`).join("\n")
  return site.replace(siteRe, (_, a: string, __: string, c: string) => `${a}${body}${c}`)
}

const replaceInline = (doc: string, open: string, close: string, body: string): string => {
  const start = doc.indexOf(open)
  const end = doc.indexOf(close)
  if (start < 0 || end < start) throw new Error(`missing the ${open} and ${close} markers`)
  return doc.slice(0, start + open.length) + body + doc.slice(end)
}

const region = (doc: string, name: string, body: string) =>
  replaceRegion(doc, `{/* features:${name} */}`, `{/* /features:${name} */}`, body)

if (import.meta.main) {
  const root = process.cwd()
  const exists = (path: string) => Bun.file(join(root, path)).exists()
  const read = (path: string) => Bun.file(join(root, path)).text()
  const entries: readonly Entry[] = FEATURES
  const fork = !(await exists(".gitpickignore"))
  const targets: { path: string; want: string }[] = []
  let values: Record<string, boolean> = Object.fromEntries(entries.map((e) => [e.key, true]))
  if (await exists(SITE)) {
    const have = await read(SITE)
    if (!fork || siteRe.test(have)) {
      const site = siteWant(
        have,
        entries.map((e) => e.key),
      )
      values = siteValues(site)
      targets.push({ path: join(root, SITE), want: site })
    } else console.log(`sync-features: skipped ${SITE}, which has no typed features export`)
  }
  const docs: [string, string, (doc: string) => string, "mdx" | "md"][] = [
    [
      FEATURES_DOC,
      "{/* features:code */}",
      (doc) => region(region(doc, "code", renderCode(values)), "table", renderTable(entries)),
      "mdx",
    ],
    [CLI_DOC, "{/* features:flags */}", (doc) => region(doc, "flags", renderFlags(entries)), "mdx"],
    [
      README,
      "<!-- features -->",
      (doc) => replaceInline(doc, "<!-- features -->", "<!-- /features -->", renderList(entries)),
      "md",
    ],
  ]
  for (const [path, marker, render, ext] of docs) {
    if (fork && !(await exists(path))) console.log(`sync-features: skipped ${path}, not found`)
    else {
      const doc = await read(path)
      if (fork && !doc.includes(marker))
        console.log(`sync-features: skipped ${path}, no features markers`)
      else {
        const want = render(doc)
        targets.push({
          path: join(root, path),
          want: path === README ? want : await formatText(want, ext),
        })
      }
    }
  }
  await syncFiles(targets, { fix: "bun run sync" })
}
