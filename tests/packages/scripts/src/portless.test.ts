import { afterAll, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { deriveUrls, fixedPort, labelledWebs } from "../../../../packages/scripts/src/portless"

const roots: string[] = []
afterAll(() => {
  for (const root of roots) rmSync(root, { force: true, recursive: true })
})
const tree = (...apps: string[]) => {
  const root = mkdtempSync(join(tmpdir(), "portless-"))
  roots.push(root)
  for (const app of apps) {
    mkdirSync(join(root, "web", app), { recursive: true })
    writeFileSync(join(root, "web", app, "package.json"), "{}\n")
  }
  return root
}

const start = "http://start.zerostarter.localhost:1355"
const main = {
  api: "http://api.zerostarter.localhost:1355",
  web: "http://zerostarter.localhost:1355",
  webs: ["http://zerostarter.localhost:1355", start],
}

const featStart = "http://feat.start.zerostarter.localhost:1355"
const worktree = {
  api: "http://feat.api.zerostarter.localhost:1355",
  web: "http://feat.zerostarter.localhost:1355",
  webs: ["http://feat.zerostarter.localhost:1355", featStart],
}

test("labelledWebs names each web app on disk but web/next, which takes no label", () => {
  expect(labelledWebs(tree("next"))).toEqual([])
  expect(labelledWebs(tree("next", "start"))).toEqual(["start"])
  expect(labelledWebs(tree("vite", "next", "start"))).toEqual(["start", "vite"])
})

test("fixedPort gives each labelled web app its own port, and web/next and the api none", () => {
  expect(fixedPort("start", ["start"])).toBe("3001")
  expect(fixedPort("vite", ["start", "vite"])).toBe("3002")
  expect(fixedPort("next", ["start"])).toBeUndefined()
  expect(fixedPort("hono", ["start"])).toBeUndefined()
})

test("this checkout holds web/start, so deriveUrls reads it from disk by default", () => {
  expect(deriveUrls("http://zerostarter.localhost:1355")).toEqual({ ...main, app: main.web })
})

test("with web/start absent, as in a fork, only the web origin is trusted", () => {
  const fork = labelledWebs(tree("next"))
  expect(deriveUrls("http://zerostarter.localhost:1355", fork).webs).toEqual([main.web])
  expect(deriveUrls("http://api.zerostarter.localhost:1355", fork)).toEqual({
    api: main.api,
    app: main.web,
    web: main.web,
    webs: [main.web],
  })
})

test("deriveUrls adds each app label to the web host (main checkout)", () => {
  expect(deriveUrls("http://zerostarter.localhost:1355", ["start"])).toEqual({
    ...main,
    app: main.web,
  })
})

test("deriveUrls swaps the app label of the api host (main checkout)", () => {
  expect(deriveUrls("http://api.zerostarter.localhost:1355", ["start"])).toEqual({
    ...main,
    app: main.web,
  })
})

test("deriveUrls names the start host as its own app (main checkout)", () => {
  expect(deriveUrls(start, ["start"])).toEqual({ ...main, app: start })
})

test("deriveUrls handles the branch-prefixed web host (worktree)", () => {
  expect(deriveUrls("http://feat.zerostarter.localhost:1355", ["start"])).toEqual({
    ...worktree,
    app: worktree.web,
  })
})

test("deriveUrls handles the branch-prefixed api host (worktree)", () => {
  expect(deriveUrls("http://feat.api.zerostarter.localhost:1355", ["start"])).toEqual({
    ...worktree,
    app: worktree.web,
  })
})

test("deriveUrls handles the branch-prefixed start host (worktree)", () => {
  expect(deriveUrls(featStart, ["start"])).toEqual({ ...worktree, app: featStart })
})
