import { expect, test } from "bun:test"

import { cookieConfig, localhostHost } from "../../../../../packages/auth/src/lib/utils"
import type { ParsedHost } from "../../../../../packages/auth/src/lib/utils"

// A real tldts parse result (allowPrivateDomains), narrowed to the fields cookieConfig reads.
const host = (h: Partial<ParsedHost>): ParsedHost => ({
  domain: null,
  isIp: false,
  isPrivate: false,
  publicSuffix: null,
  subdomain: null,
  ...h,
})

test("cookieConfig scopes the cookie to the environment subdomain in production", () => {
  expect(
    cookieConfig(host({ domain: "example.com", publicSuffix: "com", subdomain: "api" })),
  ).toEqual({
    cookieDomain: ".example.com",
    cookiePrefix: undefined,
    isPrivate: false,
  })
  expect(
    cookieConfig(host({ domain: "example.com", publicSuffix: "com", subdomain: "api.canary" })),
  ).toEqual({ cookieDomain: ".canary.example.com", cookiePrefix: "canary", isPrivate: false })
  expect(
    cookieConfig(host({ domain: "example.com", publicSuffix: "com", subdomain: "api.dev" })),
  ).toEqual({ cookieDomain: ".dev.example.com", cookiePrefix: "dev", isPrivate: false })
})

test("cookieConfig is host-only for an apex, a bare host, an IP, and the null-host fallback", () => {
  expect(cookieConfig(host({ domain: "example.com", publicSuffix: "com", subdomain: "" }))).toEqual(
    {
      cookieDomain: undefined,
      cookiePrefix: undefined,
      isPrivate: false,
    },
  )
  // Bare localhost: tldts leaves domain null.
  expect(cookieConfig(host({ publicSuffix: "localhost" }))).toEqual({
    cookieDomain: undefined,
    cookiePrefix: undefined,
    isPrivate: false,
  })
  // IP: tldts passes isPrivate through as null.
  expect(cookieConfig(host({ isIp: true, isPrivate: null }))).toEqual({
    cookieDomain: undefined,
    cookiePrefix: undefined,
    isPrivate: null,
  })
  // The build config's null-host fallback (a bare tsdown run without the generate step).
  expect(cookieConfig(host({ isPrivate: null }))).toEqual({
    cookieDomain: undefined,
    cookiePrefix: undefined,
    isPrivate: null,
  })
})

test("cookieConfig shares the cookie across web + api under portless (.localhost)", () => {
  for (const subdomain of ["", "api", "feat.api"]) {
    expect(
      cookieConfig(host({ domain: "zerostarter.localhost", publicSuffix: "localhost", subdomain })),
    ).toEqual({ cookieDomain: ".zerostarter.localhost", cookiePrefix: undefined, isPrivate: false })
  }
})

test("localhostHost re-derives portless .localhost hosts, feeding cookieConfig a shared Domain", () => {
  // The api host portless injects at runtime; web and api both sit under zerostarter.localhost.
  expect(localhostHost("http://api.zerostarter.localhost:1355")).toEqual({
    domain: "zerostarter.localhost",
    isIp: false,
    isPrivate: false,
    publicSuffix: "localhost",
    subdomain: "api",
  })
  // A worktree prefixes each host with the branch label; the Domain still collapses to the base.
  expect(localhostHost("http://feat.api.zerostarter.localhost:1355")).toEqual({
    domain: "zerostarter.localhost",
    isIp: false,
    isPrivate: false,
    publicSuffix: "localhost",
    subdomain: "feat.api",
  })
  expect(localhostHost("http://zerostarter.localhost:1355")!.domain).toBe("zerostarter.localhost")
  for (const url of [
    "http://api.zerostarter.localhost:1355",
    "http://feat.api.zerostarter.localhost:1355",
    "http://zerostarter.localhost:1355",
  ]) {
    expect(cookieConfig(localhostHost(url)!).cookieDomain).toBe(".zerostarter.localhost")
  }
})

test("localhostHost returns null for bare localhost, real hosts, and unparseable URLs", () => {
  // Docker and PORTLESS=0 serve bare localhost across ports: host-only is correct, so fall through to the baked breakdown.
  expect(localhostHost("http://localhost:4000")).toBeNull()
  expect(localhostHost("http://localhost")).toBeNull()
  // Real deploys keep the build-time PSL breakdown.
  expect(localhostHost("https://api.example.com")).toBeNull()
  expect(localhostHost("https://myapp-api.vercel.app")).toBeNull()
  expect(localhostHost("not a url")).toBeNull()
})

test("cookieConfig treats a multi-level public suffix as an apex, not a shareable parent", () => {
  expect(
    cookieConfig(host({ domain: "example.co.uk", publicSuffix: "co.uk", subdomain: "" })),
  ).toEqual({
    cookieDomain: undefined,
    cookiePrefix: undefined,
    isPrivate: false,
  })
  expect(
    cookieConfig(host({ domain: "example.co.uk", publicSuffix: "co.uk", subdomain: "api" })),
  ).toEqual({ cookieDomain: ".example.co.uk", cookiePrefix: undefined, isPrivate: false })
  // "example" is the registrable name on a ccTLD, not an environment prefix.
  expect(
    cookieConfig(host({ domain: "example.co.uk", publicSuffix: "co.uk", subdomain: "api.canary" })),
  ).toEqual({ cookieDomain: ".canary.example.co.uk", cookiePrefix: "canary", isPrivate: false })
})

test("cookieConfig passes isPrivate through for a public hosting suffix and stays host-only", () => {
  expect(
    cookieConfig(
      host({
        domain: "myapp-api.vercel.app",
        isPrivate: true,
        publicSuffix: "vercel.app",
        subdomain: "",
      }),
    ),
  ).toEqual({ cookieDomain: undefined, cookiePrefix: undefined, isPrivate: true })
  expect(
    cookieConfig(
      host({
        domain: "myapp.pages.dev",
        isPrivate: true,
        publicSuffix: "pages.dev",
        subdomain: "",
      }),
    ),
  ).toEqual({ cookieDomain: undefined, cookiePrefix: undefined, isPrivate: true })
  expect(
    cookieConfig(
      host({
        domain: "myuser.github.io",
        isPrivate: true,
        publicSuffix: "github.io",
        subdomain: "",
      }),
    ),
  ).toEqual({ cookieDomain: undefined, cookiePrefix: undefined, isPrivate: true })
})

test("cookieConfig still computes a domain under a private suffix with a subdomain; isPrivate wins in index.ts", () => {
  // Unreachable on Vercel/Pages in practice; documents that index.ts's isPrivate branch overrides the computed cross-subdomain domain rather than sharing it.
  expect(
    cookieConfig(
      host({
        domain: "myapp.vercel.app",
        isPrivate: true,
        publicSuffix: "vercel.app",
        subdomain: "api",
      }),
    ),
  ).toEqual({ cookieDomain: ".myapp.vercel.app", cookiePrefix: undefined, isPrivate: true })
})
