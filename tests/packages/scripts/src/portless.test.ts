import { expect, test } from "bun:test"

import { deriveUrls } from "../../../../packages/scripts/src/portless"

const main = {
  api: "http://api.zerostarter.localhost:1355",
  start: "http://start.zerostarter.localhost:1355",
  web: "http://zerostarter.localhost:1355",
}

const worktree = {
  api: "http://feat.api.zerostarter.localhost:1355",
  start: "http://feat.start.zerostarter.localhost:1355",
  web: "http://feat.zerostarter.localhost:1355",
}

test("deriveUrls adds each app label to the web host (main checkout)", () => {
  expect(deriveUrls("http://zerostarter.localhost:1355")).toEqual({ ...main, app: main.web })
})

test("deriveUrls swaps the app label of the api host (main checkout)", () => {
  expect(deriveUrls("http://api.zerostarter.localhost:1355")).toEqual({ ...main, app: main.web })
})

test("deriveUrls names the start host as its own app (main checkout)", () => {
  expect(deriveUrls("http://start.zerostarter.localhost:1355")).toEqual({
    ...main,
    app: main.start,
  })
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
  expect(deriveUrls("http://feat.start.zerostarter.localhost:1355")).toEqual({
    ...worktree,
    app: worktree.start,
  })
})
