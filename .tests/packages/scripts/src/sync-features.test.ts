import { expect, test } from "bun:test"

import { join } from "pathe"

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
