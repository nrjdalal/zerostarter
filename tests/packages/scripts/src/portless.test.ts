import { expect, test } from "bun:test"

import { deriveUrls } from "../../../../packages/scripts/src/portless"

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

test("deriveUrls adds each app label to the web host (main checkout)", () => {
  expect(deriveUrls("http://zerostarter.localhost:1355")).toEqual({ ...main, app: main.web })
})

test("deriveUrls swaps the app label of the api host (main checkout)", () => {
  expect(deriveUrls("http://api.zerostarter.localhost:1355")).toEqual({ ...main, app: main.web })
})

test("deriveUrls names the start host as its own app (main checkout)", () => {
  expect(deriveUrls(start)).toEqual({ ...main, app: start })
})

test("deriveUrls handles the branch-prefixed web host (worktree)", () => {
  expect(deriveUrls("http://feat.zerostarter.localhost:1355")).toEqual({
    ...worktree,
    app: worktree.web,
  })
})

test("deriveUrls handles the branch-prefixed api host (worktree)", () => {
  expect(deriveUrls("http://feat.api.zerostarter.localhost:1355")).toEqual({
    ...worktree,
    app: worktree.web,
  })
})

test("deriveUrls handles the branch-prefixed start host (worktree)", () => {
  expect(deriveUrls(featStart)).toEqual({ ...worktree, app: featStart })
})
