import { join, resolve } from "pathe"

import { compare } from "@/sort-check"

if (process.argv.includes("--help")) {
  console.log(
    `Usage: bun run first-load-js [--check | --write "<reason>"]. After a build, prints each route's first-load JS and the site's CSS, in gzip (1 KB = 1,000 B). --check fails on a route, or on the CSS, more than 8 KB over its number in web/next/first-load.json, and --write records today's numbers.`,
  )
  process.exit(0)
}

const check = process.argv.includes("--check")
const write = process.argv.includes("--write")
const reason = process.argv[process.argv.indexOf("--write") + 1]?.trim()
if (write && (check || !reason || reason.startsWith("--"))) {
  console.error(`Say why, and leave --check out: bun run first-load-js --write "<reason>"`)
  process.exit(1)
}

const ROOM = 8000
const web = resolve("web/next")
const server = join(web, ".next/server")
const numbers = Bun.file(join(web, "first-load.json"))
const stats = Bun.file(join(web, ".next/diagnostics/route-bundle-stats.json"))
const routes: { firstLoadChunkPaths: string[]; route: string }[] = await stats.json()

// WHY: the pages name their stylesheets, since a build that Turbo restores can leave another build's in .next/static
const pages: Record<string, { entryCSSFiles: Record<string, { path: string }[]> }> = {}
Object.assign(globalThis, { __RSC_MANIFEST: pages })
const paths: Record<string, string> = await Bun.file(join(server, "app-paths-manifest.json")).json()
for (const file of Object.values(paths))
  if (file.endsWith("/page.js"))
    await import(join(server, file.replace(/\.js$/, "_client-reference-manifest.js")))
const css = Object.values(pages).flatMap((page) => Object.values(page.entryCSSFiles).flat())

const gzip = async (files: string[]) => {
  const bytes = await Promise.all(files.map((file) => Bun.file(join(web, file)).bytes()))
  return bytes.reduce((sum, file) => sum + Bun.gzipSync(file).length, 0)
}
const sizes: Record<string, number> = {
  "all CSS": await gzip([...new Set(css.map(({ path }) => join(".next", path)))]),
}
for (const { firstLoadChunkPaths, route } of routes) sizes[route] = await gzip(firstLoadChunkPaths)

const recorded: { reason?: string; sizes: Record<string, number> } = (await numbers.exists())
  ? await numbers.json()
  : { sizes: {} }
const over = (name: string) => sizes[name] - (recorded.sizes[name] ?? Infinity) > ROOM
const names = Object.keys(sizes).toSorted(compare)
const kb = (bytes: number | undefined, none: string) =>
  (bytes === undefined ? none : `${(bytes / 1000).toFixed(1)} KB`).padStart(10)
for (const name of Object.keys({ ...recorded.sizes, ...sizes }).toSorted(compare))
  console.log(
    `${name.padEnd(28)}${kb(sizes[name], "gone")}${kb(recorded.sizes[name], "new")}${over(name) ? "  OVER" : ""}`,
  )

if (write) {
  const now = Object.fromEntries(names.map((name) => [name, sizes[name]]))
  await Bun.write(numbers, `${JSON.stringify({ reason, sizes: now }, null, 2)}\n`)
} else if (check && names.some(over)) {
  console.error(
    `\nThe lines marked OVER are more than 8 KB over their number. "bunx next analyze" in web/next shows what is inside. If the route needs it, run bun run first-load-js --write "<reason>" and commit web/next/first-load.json.`,
  )
  process.exit(1)
}
