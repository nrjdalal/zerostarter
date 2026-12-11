import { expect, test } from "bun:test"

import { deriveUrls } from "../../../../packages/scripts/src/portless"

const names = { api: "api.zerostarter", web: "zerostarter" }

test("deriveUrls swaps the web name for the api name (main checkout)", () => {
  expect(deriveUrls("http://zerostarter.localhost:1355", names.web, names)).toEqual({
    api: "http://api.zerostarter.localhost:1355",
    web: "http://zerostarter.localhost:1355",
  })
})

test("deriveUrls swaps the api name for the web name (main checkout)", () => {
  expect(deriveUrls("http://api.zerostarter.localhost:1355", names.api, names)).toEqual({
    api: "http://api.zerostarter.localhost:1355",
    web: "http://zerostarter.localhost:1355",
  })
})

test("deriveUrls keeps the branch prefix on the web host (worktree)", () => {
  expect(deriveUrls("http://feat.zerostarter.localhost:1355", names.web, names)).toEqual({
    api: "http://feat.api.zerostarter.localhost:1355",
    web: "http://feat.zerostarter.localhost:1355",
  })
})

test("deriveUrls keeps the branch prefix on the api host (worktree)", () => {
  expect(deriveUrls("http://feat.api.zerostarter.localhost:1355", names.api, names)).toEqual({
    api: "http://feat.api.zerostarter.localhost:1355",
    web: "http://feat.zerostarter.localhost:1355",
  })
})

test("deriveUrls reads a branch named api as the prefix, not as the api host", () => {
  expect(deriveUrls("http://api.zerostarter.localhost:1355", names.web, names)).toEqual({
    api: "http://api.api.zerostarter.localhost:1355",
    web: "http://api.zerostarter.localhost:1355",
  })
})

test("deriveUrls keeps a dotted prefix whole", () => {
  expect(deriveUrls("http://a.b.zerostarter.localhost:1355", names.web, names)).toEqual({
    api: "http://a.b.api.zerostarter.localhost:1355",
    web: "http://a.b.zerostarter.localhost:1355",
  })
  expect(deriveUrls("http://a.b.api.zerostarter.localhost:1355", names.api, names)).toEqual({
    api: "http://a.b.api.zerostarter.localhost:1355",
    web: "http://a.b.zerostarter.localhost:1355",
  })
})
