import { expect, test } from "bun:test"

import { join } from "pathe"

import { manifestPaths } from "../packages/scripts/src/deps-manager"
import { routes } from "../web/next/src/lib/routes"
import { git } from "./git"
import { scan } from "./glob"
import { fromRoot, root } from "./root"

// WHY: each test here holds a rule on every file of its kind, so it stays in the starter, where no owner's own file can turn it red.

const ROUTERS = fromRoot("api/hono/src/routers")
const app = fromRoot("web/next/src/app")
const web = fromRoot("web/next/src")
const readWeb = (path: string) => Bun.file(join(web, path)).text()

const src = "api/hono/src"

const sources = async () => {
  const found: Record<string, string> = {}
  for await (const path of scan(`${src}/**/*.ts`, root)) {
    if (path !== `${src}/lib/error.ts`) found[path] = await Bun.file(join(root, path)).text()
  }
  return found
}

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0

test("only the not-found and rate-limit handlers return jsonError, since a handler must return its response", async () => {
  const returns: Record<string, number> = {}
  for (const [path, text] of Object.entries(await sources())) {
    const n = count(text, /\bjsonError\(/g)
    if (n) returns[path] = n
  }
  expect(returns).toEqual({
    [`${src}/index.ts`]: 1,
    [`${src}/middlewares/rate-limiter.ts`]: 1,
  })
})

test("no file outside lib/error.ts throws a bare HTTPException", async () => {
  const throws = Object.entries(await sources())
    .filter(([, text]) => /new HTTPException\(/.test(text))
    .map(([path]) => path)
  expect(throws).toEqual([])
})

test("every top-level router file is mounted, in index.ts or by another router", async () => {
  const files = (await Array.fromAsync(new Bun.Glob("*.ts").scan(ROUTERS))).filter(
    (file) => file !== "index.ts",
  )
  const sources = await Promise.all(
    [fromRoot("api/hono/src/index.ts"), ...files.map((file) => join(ROUTERS, file))].map((path) =>
      Bun.file(path).text(),
    ),
  )
  const unmounted = files.filter((file) => {
    const camel = file.replace(/\.ts$/, "").replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
    const mount = new RegExp(`\\.route\\("[^"]*", ${camel}Router\\)`)
    return !sources.some((source) => mount.test(source))
  })
  expect(unmounted).toEqual([])
})

const pages = new Map<string, string>()
for await (const file of scan("**/page.tsx", app)) {
  const segments = file.split("/").slice(0, -1)
  pages.set(`/${segments.filter((s) => !/^\(.+\)$|^\[\[\.\.\..+\]\]$/.test(s)).join("/")}`, file)
}

test("every console and dashboard page has a route, and every route has a page", () => {
  const gated = [...pages]
    .filter(([, file]) => /^\((?:console|protected)\)\//.test(file) && !file.includes("/[..."))
    .map(([path]) => path)
  expect(gated.filter((path) => !routes.some((route) => route.path === path))).toEqual([])
  expect(routes.filter((route) => !pages.has(route.path)).map((route) => route.path)).toEqual([])
})

test("each page behind the session gate is allowed to block on the session read, with its reason on the line above", async () => {
  const pages: string[] = []
  const offenders: string[] = []
  for await (const file of scan("{(console),(protected)}/**/page.tsx", app)) {
    pages.push(file)
    const source = await Bun.file(join(app, file)).text()
    if (!/\n\/\/ WHY: [^\n]+\nexport const instant = false\n/.test(source)) offenders.push(file)
  }
  expect(pages.length).toBeGreaterThan(0)
  expect(offenders).toEqual([])
})

test("no data table formats a date with toLocaleDateString", async () => {
  const offenders: string[] = []
  for await (const file of scan("**/data-columns*.tsx", app)) {
    if ((await Bun.file(join(app, file)).text()).includes("toLocaleDateString"))
      offenders.push(file)
  }
  expect(offenders).toEqual([])
})

test("no file renders two mains, and no layout wraps Fumadocs' own main in another", async () => {
  const files = (await Array.fromAsync(scan("**/*.tsx", web))).filter(
    (file) => !file.startsWith("components/ui/"),
  )
  const sources = await Promise.all(files.map(async (file) => [file, await readWeb(file)] as const))
  for (const [file, text] of sources) {
    const mains = text.match(/<main\b/g)?.length ?? 0
    expect(`${file} ${mains <= 1}`).toBe(`${file} true`)
    if (/<(Content|Docs)Layout\b/.test(text)) expect(`${file} ${mains}`).toBe(`${file} 0`)
  }
})

test("the manifests read are the root's and every workspace's, the package.json files git does not ignore outside a dot folder", async () => {
  const rootPkg = await Bun.file(join(root, "package.json")).json()
  const files = git(
    root,
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ":(glob)**/package.json",
    ":(exclude,glob)**/.*/**",
  )
    .split("\n")
    .filter(Boolean)
    .sort()
  expect(await manifestPaths(rootPkg, root)).toEqual(files)
})

test("the root layout renders no navbar; each area outside the two shells renders its own", async () => {
  expect(await readWeb("app/layout.tsx")).not.toContain("Navbar")
  for (const [path, tag] of [
    ["app/(content)/blog/layout.tsx", '<Navbar active="/blog" />'],
    ["app/(content)/docs/layout.tsx", '<Navbar active="/docs" />'],
    ["app/error.tsx", "<Navbar />"],
    ["app/not-found.tsx", "<Navbar />"],
    ["app/waitlist/layout.tsx", "<Navbar />"],
  ])
    expect(await readWeb(path)).toContain(tag)
  for (const shell of ["app/(console)/console/layout.tsx", "app/(protected)/layout.tsx"])
    expect(await readWeb(shell)).not.toContain("Navbar")
})

test.each(["app/(content)/blog/[[...slug]]/page.tsx", "app/(content)/docs/[[...slug]]/page.tsx"])(
  "%s is allowed to block, with its reason on the line above",
  async (page) => {
    expect(await readWeb(page)).toMatch(/\n\/\/ WHY: [^\n]+\nexport const instant = false\n/)
  },
)
