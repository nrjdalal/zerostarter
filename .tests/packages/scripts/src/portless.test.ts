import { expect, test } from "bun:test"

import { deriveUrls, devHost } from "../../../../packages/scripts/src/portless"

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

test("devHost binds next dev to 127.0.0.1 when HOST is unset", () => {
  expect(devHost(["next", "dev"], undefined)).toEqual({
    cmd: ["next", "dev", "-H", "127.0.0.1"],
    host: "127.0.0.1",
  })
})

test("devHost opens next dev to the network under HOST=0.0.0.0", () => {
  expect(devHost(["next", "dev"], "0.0.0.0")).toEqual({
    cmd: ["next", "dev", "-H", "0.0.0.0"],
    host: "0.0.0.0",
  })
})

test("devHost hands the API its host through HOST alone, and leaves its command as it is", () => {
  expect(devHost(["bun", "--hot", "src/index.ts"], undefined)).toEqual({
    cmd: ["bun", "--hot", "src/index.ts"],
    host: "127.0.0.1",
  })
})
