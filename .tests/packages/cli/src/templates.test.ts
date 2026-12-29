import { expect, test } from "bun:test"

import {
  agentsTemplate,
  blogIndexTemplate,
  consoleIndexTemplate,
  DEFAULT_FEATURES,
  docsConfigTemplate,
  docsIndexTemplate,
  homeTemplate,
  sampleBlogPostTemplate,
  siteTemplate,
} from "../../../../packages/cli/src/templates"

const brand = { name: "acme" }

test("siteTemplate capitalizes the brand and leaks no upstream identity", () => {
  const out = siteTemplate(brand)
  expect(out).toContain('name: "Acme"')
  expect(out).not.toContain("zerostarter")
  expect(out).not.toContain("nrjdalal")
})

test("siteTemplate emits the fork feature defaults (organizations and waitlist off)", () => {
  const out = siteTemplate(brand)
  expect(out).toContain("export const features: Record<FeatureKey, boolean> = {")
  expect(out).not.toContain("undefined")
  expect(out).toContain("organizations: false")
  expect(out).toContain("waitlist: false")
  expect(out).toContain("docs: true")
  expect(out).toContain("export type Feature = keyof typeof features")
})

test("siteTemplate honors an explicit feature set", () => {
  const out = siteTemplate(brand, {
    ...DEFAULT_FEATURES,
    apiDocs: false,
    blog: false,
    organizations: true,
    waitlist: true,
  })
  expect(out).toContain("apiDocs: false")
  expect(out).toContain("blog: false")
  expect(out).toContain("organizations: true")
  expect(out).toContain("waitlist: true")
})

test("homeTemplate branches between the waitlist and a plain landing", () => {
  const out = homeTemplate()
  expect(out).toContain('import { WaitlistPage } from "@/app/waitlist/lazy"')
  expect(out).toMatch(/\{features\.waitlist \? \(\s*<WaitlistPage \/>\s*\) : \(\s*<main /)
  // WHY: a redirect would drop the sign-in message in the address and blink on every click on the logo.
  expect(out).not.toContain("redirect")
  expect(out).toContain('alternates: { canonical: "/" }')
  expect(out).toContain("{site.name}")
  expect(out).not.toContain("zerostarter")
})

test("homeTemplate renders the site navbar, since the root layout renders none", () => {
  expect(homeTemplate()).toContain("<Navbar />")
})

test("generated docs.config.ts is a valid DocsConfig satisfies block", () => {
  const out = docsConfigTemplate()
  expect(out).toContain("satisfies DocsConfig")
  expect(out).toContain("export default docsConfig")
})

// A fork inherits the skills-manager pre-commit hook, and that script throws on an AGENTS.md without these markers. Without them a scaffolded fork could not make its first commit.
test("agentsTemplate carries the skills-table markers the fork's pre-commit hook needs", () => {
  const out = agentsTemplate()
  for (const id of ["custom", "vendored"]) {
    // the same shape packages/scripts/src/skills-manager.ts matches when it rewrites a region
    expect(out).toMatch(new RegExp(`(<!-- skills:${id} -->)[\\s\\S]*?(<!-- /skills:${id} -->)`))
  }
})

test("content + agent stubs are brand-free", () => {
  const stubs = [
    docsIndexTemplate(),
    blogIndexTemplate("2026-01-01"),
    sampleBlogPostTemplate("2026-01-01"),
    consoleIndexTemplate(),
    agentsTemplate(),
  ]
  for (const out of stubs) {
    expect(out).not.toContain("zerostarter")
    expect(out).not.toContain("nrjdalal")
  }
})

test("siteTemplate emits the name as a safe string literal, so a quote in a directory name cannot break out of it", () => {
  const out = siteTemplate({ name: 'ac"me";process.exit(1);//' })
  expect(out).toContain('name: "Ac\\"me\\";process.exit(1);//",')
  expect(out).toContain('description: "Ac\\"me\\";process.exit(1);// is just getting started.')
  expect(out).not.toContain('name: "Ac"me')
})

test("siteTemplate escapes a backslash and a newline in the name the same way", () => {
  const out = siteTemplate({ name: "back\\slash\nline" })
  expect(out).toContain('name: "Back\\\\slash\\nline",')
})
