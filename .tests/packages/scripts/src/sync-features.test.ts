import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import {
  DEFAULT_FEATURES,
  readmeTemplate,
  siteTemplate,
} from "../../../../packages/cli/src/templates"
import {
  renderCode,
  renderFlags,
  renderList,
  renderTable,
  siteWant,
} from "../../../../packages/scripts/src/sync-features"

const root = join(import.meta.dir, "../../../..")

const entries = [
  { name: "beta thing", forkDefault: false, key: "betaThing", off: "it 404s", surface: "`/beta`" },
  { name: "docs", forkDefault: true, key: "docs", off: "`/docs` 404s", surface: "`/docs`" },
]

test("renderCode lists every key with its value", () => {
  expect(renderCode({ betaThing: true, docs: false })).toBe(
    "```ts\nexport const features: Record<FeatureKey, boolean> = {\n  betaThing: true,\n  docs: false,\n}\n```",
  )
})

test("renderTable has a row per flag with its fork default", () => {
  const table = renderTable(entries)
  expect(table).toContain("| `betaThing` | `/beta` | it 404s | Off |")
  expect(table).toContain("| `docs` | `/docs` | `/docs` 404s | On |")
})

test("renderFlags names every flag and the ones off by default", () => {
  const text = renderFlags(entries)
  expect(text).toContain("`--beta-thing` and `--docs`")
  expect(text).toContain("All are on by default except `betaThing`")
})

test("renderList joins the names", () => {
  expect(renderList(entries)).toBe("beta thing and docs")
})

test("siteWant keeps each value, adds a new key as true and drops a removed one", () => {
  const site =
    "export const features: Record<FeatureKey, boolean> = {\n  docs: false,\n  gone: true,\n}\n"
  expect(siteWant(site, ["betaThing", "docs"])).toBe(
    "export const features: Record<FeatureKey, boolean> = {\n  betaThing: true,\n  docs: false,\n}\n",
  )
})

test("sync-features --check passes on the repo", () => {
  const run = Bun.spawnSync(
    [process.execPath, "packages/scripts/src/sync-features.ts", "--check"],
    {
      cwd: root,
      stderr: "pipe",
      stdout: "pipe",
    },
  )
  expect(run.stderr.toString()).toBe("")
  expect(run.exitCode).toBe(0)
})

const inFork = async (site: string, readme?: string, starter = false) => {
  const dir = mkdtempSync(join(tmpdir(), "sync-features-fork-"))
  try {
    mkdirSync(join(dir, "packages/config/src"), { recursive: true })
    writeFileSync(join(dir, "packages/config/src/site.ts"), site)
    if (starter) {
      writeFileSync(join(dir, ".gitpickignore"), "")
      for (const doc of [
        "web/next/content/docs/getting-started/cli.mdx",
        "web/next/content/docs/manage/features.mdx",
      ]) {
        mkdirSync(join(dir, doc, ".."), { recursive: true })
        writeFileSync(join(dir, doc), await Bun.file(join(root, doc)).text())
      }
    }
    if (readme !== undefined) writeFileSync(join(dir, "README.md"), readme)
    const run = Bun.spawn(
      [process.execPath, join(root, "packages/scripts/src/sync-features.ts"), "--check"],
      {
        cwd: dir,
        stderr: "pipe",
        stdout: "pipe",
      },
    )
    return { code: await run.exited, out: await new Response(run.stdout).text() }
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
}

test("sync-features --check passes in a fork layout with no docs or README", async () => {
  expect((await inFork(siteTemplate({ name: "acme" }, DEFAULT_FEATURES))).code).toBe(0)
})

test("sync-features skips a fork's README that has no markers, with one printed line", async () => {
  const run = await inFork(
    siteTemplate({ name: "acme" }, DEFAULT_FEATURES),
    readmeTemplate({ name: "acme" }),
  )
  expect(run.code).toBe(0)
  expect(run.out).toContain("sync-features: skipped README.md")
})

test("sync-features fails in the starter when a marker or a docs file is gone", async () => {
  const site = await Bun.file(join(root, "packages/config/src/site.ts")).text()
  const readme = await Bun.file(join(root, "README.md")).text()
  expect((await inFork(site, readme, true)).code).toBe(0)
  expect((await inFork(site, readmeTemplate({ name: "acme" }), true)).code).toBe(1)
  expect((await inFork(site, undefined, true)).code).toBe(1)
})

test("sync-features names each docs file it skips", async () => {
  const run = await inFork(siteTemplate({ name: "acme" }, DEFAULT_FEATURES))
  for (const file of ["features.mdx", "cli.mdx", "README.md"]) expect(run.out).toContain(file)
})

test("sync-features skips, with one printed line, a site.ts from an older CLI", async () => {
  const run = await inFork("export const features = {\n  blog: true,\n}\n")
  expect(run.code).toBe(0)
  expect(run.out).toContain("skipped")
})
