import { join, resolve } from "pathe"

if (process.argv.includes("--help")) {
  console.log(
    `Usage: bun run first-load-js [--check | --write "<reason>"]. After a build, prints each route's first-load JS and the site's CSS, in gzip (1 KB = 1,000 B). --check fails on a route more than 8 KB over its number in web/next/first-load.json, and --write records today's numbers.`,
  )
  process.exit(0)
}

const ROOM = 8000
const web = resolve("web/next")
const numbers = Bun.file(join(web, "first-load.json"))
const stats = Bun.file(join(web, ".next/diagnostics/route-bundle-stats.json"))
const routes: { firstLoadChunkPaths: string[]; route: string }[] = await stats.json()
const css = [...new Bun.Glob("static/**/*.css").scanSync(join(web, ".next"))]

const gzip = async (files: string[]) => {
  const bytes = await Promise.all(files.map((file) => Bun.file(join(web, file)).bytes()))
  return bytes.reduce((sum, file) => sum + Bun.gzipSync(file).length, 0)
}
const sizes: Record<string, number> = {
  "all CSS": await gzip(css.map((file) => join(".next", file))),
}
for (const { firstLoadChunkPaths, route } of routes) sizes[route] = await gzip(firstLoadChunkPaths)

const recorded: { reason?: string; sizes: Record<string, number> } = (await numbers.exists())
  ? await numbers.json()
  : { sizes: {} }
const over = (name: string) => sizes[name] - (recorded.sizes[name] ?? Infinity) > ROOM
const names = Object.keys(sizes).sort()
const kb = (bytes?: number) => (bytes ? `${(bytes / 1000).toFixed(1)} KB` : "new").padStart(10)
for (const name of names)
  console.log(
    `${name.padEnd(28)}${kb(sizes[name])}${kb(recorded.sizes[name])}${over(name) ? "  OVER" : ""}`,
  )

const write = process.argv.indexOf("--write")
const reason = process.argv[write + 1]
if (write > 0) {
  if (!reason) {
    console.error(`\nSay why: bun run first-load-js --write "<reason>"`)
    process.exit(1)
  }
  const now = Object.fromEntries(names.map((name) => [name, sizes[name]]))
  await Bun.write(numbers, `${JSON.stringify({ reason, sizes: now }, null, 2)}\n`)
} else if (process.argv.includes("--check") && names.some(over)) {
  console.error(
    `\nThe lines marked OVER are more than 8 KB over their number. "bunx next analyze" in web/next shows what is inside. If the route needs it, run bun run first-load-js --write "<reason>" and commit web/next/first-load.json.`,
  )
  process.exit(1)
}
