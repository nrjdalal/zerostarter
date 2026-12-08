import { expect, test } from "bun:test"

import { deriveUrls } from "../../../../packages/scripts/src/portless"

test("deriveUrls toggles the api label from the web host (main checkout)", () => {
  expect(deriveUrls("http://zerostarter.localhost:1355")).toEqual({
    api: "http://api.zerostarter.localhost:1355",
    web: "http://zerostarter.localhost:1355",
  })
})

test("deriveUrls toggles the api label from the api host (main checkout)", () => {
  expect(deriveUrls("http://api.zerostarter.localhost:1355")).toEqual({
    api: "http://api.zerostarter.localhost:1355",
    web: "http://zerostarter.localhost:1355",
  })
})

test("deriveUrls handles the branch-prefixed web host (worktree)", () => {
  expect(deriveUrls("http://feat.zerostarter.localhost:1355")).toEqual({
    api: "http://feat.api.zerostarter.localhost:1355",
    web: "http://feat.zerostarter.localhost:1355",
  })
})

test("deriveUrls handles the branch-prefixed api host (worktree)", () => {
  expect(deriveUrls("http://feat.api.zerostarter.localhost:1355")).toEqual({
    api: "http://feat.api.zerostarter.localhost:1355",
    web: "http://feat.zerostarter.localhost:1355",
  })
})
