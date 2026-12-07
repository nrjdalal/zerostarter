import { join, resolve } from "node:path"

if (process.argv.includes("--help")) {
  console.log(
    "Usage: bun run first-load-js [.next folder]. After a build, prints each route's first-load JS, raw and gzip (1 KB = 1,000 B).",
  )
  process.exit(0)
}

const dir = resolve(process.argv[2] ?? "web/next/.next")
const { rootMainFiles }: { rootMainFiles: string[] } = await Bun.file(
  join(dir, "build-manifest.json"),
).json()
const routes: Record<string, { entryJSFiles: Record<string, string[]> }> = {}
Object.assign(globalThis, { __RSC_MANIFEST: routes })
for (const file of new Bun.Glob("server/app/**/page_client-reference-manifest.js").scanSync(dir))
  await import(join(dir, file))

function kb(bytes: number) {
  return `${(bytes / 1000).toFixed(1).padStart(7)} KB`
}
const lines: string[] = []
for (const [route, { entryJSFiles }] of Object.entries(routes)) {
  let raw = 0
  let gzip = 0
  for (const file of new Set([...rootMainFiles, ...Object.values(entryJSFiles).flat()])) {
    const bytes = await Bun.file(join(dir, file)).bytes()
    raw += bytes.length
    gzip += Bun.gzipSync(bytes).length
  }
  const path = route.replace(/\/\(.+?\)|\/page$/g, "") || "/"
  lines.push(`${path.padEnd(26)} ${kb(raw)} raw ${kb(gzip)} gzip`)
}
console.log(lines.sort().join("\n"))
