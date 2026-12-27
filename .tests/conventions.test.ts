import { expect, test } from "bun:test"

import { join } from "pathe"

import { manifestPaths } from "../packages/scripts/src/deps-manager"
import { ERROR_TEXT_LIMIT } from "../web/next/src/lib/error-text"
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

const { parseSync, Visitor } = await import(
  Bun.resolveSync("oxc-parser", fromRoot("packages/scripts"))
)

// WHY: where a sentence for a person is written, by the call it goes to and its place there.
const WORDS_AT: Record<string, number> = {
  ApiError: 2,
  errorText: 1,
  jsonError: 3,
  refused: 2,
  UserError: 0,
}

const SENTENCE = /^[A-Z].* .*\.$/

const literal = (node: any) =>
  node?.type === "TemplateLiteral"
    ? node.quasis.map((part: any) => part.value.cooked).join("")
    : node?.type === "Literal"
      ? node.value
      : undefined

const wordsIn = (path: string, text: string) => {
  const found: string[] = []
  const strings = (node: any) => {
    if (!node || typeof node !== "object") return
    const words = literal(node)
    if (typeof words === "string") found.push(words)
    else if (node.type === "ConditionalExpression") [node.consequent, node.alternate].map(strings)
    else if (node.type === "LogicalExpression") [node.left, node.right].map(strings)
    else if (node.type === "ObjectExpression")
      for (const { key, value } of node.properties)
        if (["error", "message", "title"].includes(key?.name)) strings(value)
  }
  const call = ({ arguments: args, callee }: any) => {
    const at = WORDS_AT[callee.name]
    if (at !== undefined) strings(args[at])
    else if (callee.name === "APIError") strings(args[1])
    else if (callee.object?.name === "toast" && callee.property.name === "add") strings(args[0])
    else if (callee.object?.name === "z" && path.startsWith("web/"))
      if (!["enum", "literal"].includes(callee.property.name)) args.forEach(strings)
  }
  const { errors, program } = parseSync(path, text)
  if (errors.length) throw new Error(`${path} does not parse`)
  new Visitor({
    CallExpression: call,
    NewExpression: call,
    VariableDeclarator: ({ id, init }: any) => {
      const said = init?.type === "ArrowFunctionExpression" ? init.body : init
      if (/^[A-Z].* /.test(literal(said) ?? "")) strings(said)
      if (!/(?:messages|words)$/i.test(id.name ?? "")) return
      for (const { value } of init?.properties ?? init?.expression?.properties ?? []) strings(value)
      for (const { elements } of init?.arguments?.[0]?.elements ?? []) strings(elements?.[1])
    },
  }).visit(program)
  return found
}

const misfit = (words: string) =>
  words.length > ERROR_TEXT_LIMIT || /[/\\_{}<>]|\b[A-Z]{3,}\b/.test(words)

const errorSources = async () => {
  const found: [string, string][] = []
  for (const glob of [
    "api/hono/src/**/*.ts",
    "packages/{auth,shared}/src/**/*.ts",
    "web/next/src/**/*.{ts,tsx}",
  ])
    for await (const path of scan(glob, root))
      if (!path.startsWith("web/next/src/components/ui/"))
        found.push([path, await Bun.file(join(root, path)).text()])
  return found
}

test("each sentence for a person fits the limit, a name in it not counted, and holds no path, constant or code", async () => {
  const words = (await errorSources()).flatMap(([path, text]) => wordsIn(path, text))
  expect(words.length).toBeGreaterThan(50)
  expect(words.filter(misfit)).toEqual([])
})

test.each([
  ["49 characters", `new UserError("${"a".repeat(49)}")`],
  ["a path", `toast.add({ title: "Can't read /etc/hosts.", type: "error" })`],
  ["a constant", `new ApiError(500, "X", "HONO_PORT is not set.")`],
  ["a code", `errorText(error, "The server said ECONNREFUSED.")`],
  ["a path in a constant", `export const GONE = "Can't read /etc/hosts"`],
  ["a path in a function", "export const gone = (n: number) => `Can't read /etc/${n} hosts.`"],
])("a sentence with %s is found", (_, text) => {
  expect(wordsIn("web/a.ts", text).filter(misfit)).toHaveLength(1)
})

const repeated = (files: [string, string][]) => {
  const places: Record<string, string[]> = {}
  for (const [path, text] of files) {
    const add = (words: string) => {
      if (SENTENCE.test(words)) (places[words] ??= []).push(path)
    }
    new Visitor({
      JSXText: ({ value }: any) => add(value.replace(/\s+/g, " ").trim()),
      Literal: ({ value }: any) => add(String(value)),
      TemplateLiteral: ({ quasis }: any) =>
        add(quasis.map((part: any) => part.value.cooked).join("…")),
    }).visit(parseSync(path, text).program)
  }
  return Object.entries(places).filter(([, paths]) => paths.length > 1)
}

// WHY: a generator writes the same sentence into each page it makes, and CI makes two before the tests, which git does not track.
test("each sentence is written once, so two places that say it read one constant", async () => {
  const tracked = new Set(git(root, "ls-files").split("\n"))
  const files = (await errorSources()).filter(([path]) => tracked.has(path))
  expect(files.length).toBeGreaterThan(50)
  expect(repeated(files)).toEqual([])
})

test("a sentence in two files, or twice in one, is found", () => {
  const api = `throw new ApiError(404, "NOT_FOUND", "This list is gone.")`
  const page = `const page = <p>This list is gone.</p>`
  expect(
    repeated([
      ["api/a.ts", api],
      ["web/b.tsx", page],
    ]),
  ).toEqual([["This list is gone.", ["api/a.ts", "web/b.tsx"]]])
  expect(repeated([["api/a.ts", `${api};${api}`]])).toHaveLength(1)
})

const RAW = /\b(?:e|err|error)\b(?: as \w+\))?\??\.message\b/

// WHY: og-image.tsx only writes it to the server's log.
test("no web file but lib/error-text.ts reads an error's own message", async () => {
  const raw = (await errorSources())
    .filter(([path, text]) => path.startsWith("web/") && RAW.test(text))
    .map(([path]) => path)
  expect(raw.toSorted()).toEqual([
    "web/next/src/lib/error-text.ts",
    "web/next/src/lib/og-image.tsx",
  ])
})
