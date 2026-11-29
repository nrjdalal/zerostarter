import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  checkPins,
  latestEligible,
  type Packument,
  type Pin,
  report,
} from "../../../../packages/scripts/src/check-pins"
import pins from "../../../../packages/scripts/src/pins.json"

const NOW = Date.parse("2026-11-28T00:00:00Z")
const DAY = 86_400_000
const ago = (days: number) => new Date(NOW - days * DAY).toISOString()

const pin: Pin = {
  file: "src/page.ts",
  id: "scalar",
  marker: "@scalar/api-reference@1.85.0",
  package: "@scalar/api-reference",
  recopy: "bump SCALAR_ESM_URL",
  version: "1.85.0",
}

const packument = (times: Record<string, number>): Packument => ({
  time: Object.fromEntries(Object.entries(times).map(([v, days]) => [v, ago(days)])),
})

const withTree = async (text: string, run: (root: string) => Promise<void>) => {
  const root = mkdtempSync(join(tmpdir(), "check-pins-"))
  try {
    mkdirSync(join(root, "src"))
    writeFileSync(join(root, "src/page.ts"), text)
    await run(root)
  } finally {
    rmSync(root, { force: true, recursive: true })
  }
}

const registry = (doc: Packument | Error) => async () => {
  if (doc instanceof Error) throw doc
  return doc
}

describe("latestEligible", () => {
  test("takes the newest stable version at least 3 days old", () => {
    const doc = packument({ "1.85.0": 90, "1.86.0": 10, "1.87.0": 4, "1.88.0": 1 })
    expect(latestEligible(doc, NOW)).toBe("1.87.0")
  })

  test("does not count a version under 3 days old", () => {
    const doc = packument({ "1.85.0": 90, "1.86.0": 2.9 })
    expect(latestEligible(doc, NOW)).toBe("1.85.0")
  })

  test("counts a version exactly 3 days old", () => {
    expect(latestEligible(packument({ "1.85.0": 90, "1.86.0": 3 }), NOW)).toBe("1.86.0")
  })

  test("skips prereleases and the created and modified keys", () => {
    const doc = packument({ "1.85.0": 90, "2.0.0-beta.1": 30 })
    doc.time.created = ago(400)
    doc.time.modified = ago(1)
    expect(latestEligible(doc, NOW)).toBe("1.85.0")
  })
})

describe("checkPins", () => {
  test("a pin older than the registry's latest is stale and names the item", async () => {
    await withTree("import x from '@scalar/api-reference@1.85.0'", async (root) => {
      const doc = packument({ "1.85.0": 90, "1.90.2": 10 })
      const results = await checkPins([pin], { fetchPackument: registry(doc), now: NOW, root })
      expect(results).toEqual([{ id: "scalar", kind: "stale", latest: "1.90.2", pin }])
      expect(report(results).join("\n")).toContain(
        "stale scalar: @scalar/api-reference pinned 1.85.0, latest 1.90.2: bump SCALAR_ESM_URL",
      )
    })
  })

  test("the current pin passes", async () => {
    await withTree("import x from '@scalar/api-reference@1.85.0'", async (root) => {
      const doc = packument({ "1.84.0": 100, "1.85.0": 90 })
      const results = await checkPins([pin], { fetchPackument: registry(doc), now: NOW, root })
      expect(results).toEqual([{ id: "scalar", kind: "current", pin }])
      expect(report(results)).toEqual(["current scalar: @scalar/api-reference 1.85.0"])
    })
  })

  test("a version under 3 days old does not make the pin stale", async () => {
    await withTree("import x from '@scalar/api-reference@1.85.0'", async (root) => {
      const doc = packument({ "1.85.0": 90, "1.86.0": 1 })
      const [result] = await checkPins([pin], { fetchPackument: registry(doc), now: NOW, root })
      expect(result.kind).toBe("current")
    })
  })

  test("a file that no longer holds the marker is drift", async () => {
    await withTree("import x from '@scalar/api-reference@1.90.2'", async (root) => {
      const doc = packument({ "1.85.0": 90 })
      const [result] = await checkPins([pin], { fetchPackument: registry(doc), now: NOW, root })
      expect(result).toEqual({ id: "scalar", kind: "drift", pin })
      expect(report([result]).join("\n")).toContain("drift scalar: src/page.ts no longer holds")
    })
  })

  test("a pinned file that is gone is drift, and the other pins still report", async () => {
    await withTree("import x from '@scalar/api-reference@1.85.0'", async (root) => {
      const gone: Pin = { ...pin, file: "src/renamed.ts", id: "gone" }
      const doc = packument({ "1.85.0": 90 })
      const results = await checkPins([gone, pin], {
        fetchPackument: registry(doc),
        now: NOW,
        root,
      })
      expect(results.map((result) => [result.id, result.kind])).toEqual([
        ["gone", "drift"],
        ["scalar", "current"],
      ])
    })
  })

  test("a starter-only pin whose file a fork does not take is skipped, not drift", async () => {
    await withTree("import x from '@scalar/api-reference@1.85.0'", async (root) => {
      const gone: Pin = { ...pin, file: "packages/cli/gone.ts", id: "gone", starterOnly: true }
      const doc = packument({ "1.85.0": 90, "1.90.2": 10 })
      const results = await checkPins([gone], { fetchPackument: registry(doc), now: NOW, root })
      expect(results).toEqual([{ id: "gone", kind: "skipped", pin: gone }])
      expect(report(results).join("\n")).toContain(
        "skipped gone: packages/cli/gone.ts is not in this tree",
      )
    })
  })

  test("a pin that is not starter-only stays drift when its file is gone", async () => {
    await withTree("x", async (root) => {
      const gone: Pin = { ...pin, file: "src/none.ts", id: "gone" }
      const [result] = await checkPins([gone], {
        fetchPackument: registry(packument({})),
        now: NOW,
        root,
      })
      expect(result.kind).toBe("drift")
    })
  })

  test("a registry error is could-not-check, not stale", async () => {
    await withTree("import x from '@scalar/api-reference@1.85.0'", async (root) => {
      const [result] = await checkPins([pin], {
        fetchPackument: registry(new Error("HTTP 503")),
        now: NOW,
        root,
      })
      expect(result).toEqual({ error: "HTTP 503", id: "scalar", kind: "unchecked", pin })
      expect(report([result]).join("\n")).toContain("could not check scalar: HTTP 503")
    })
  })
})

describe("pins.json", () => {
  const root = join(import.meta.dir, "../../../..")

  for (const entry of pins as Pin[]) {
    test(`${entry.id}: its file holds its marker, and the marker carries its version`, async () => {
      expect(await Bun.file(join(root, entry.file)).text()).toContain(entry.marker)
      expect(entry.marker).toContain(entry.version)
    })
  }
})

const COPY = /\b(?:vendored|ported|condensed|copied|inlined)(?:\/\w+)? from\b/i

const EXEMPT: Record<string, string> = {
  "packages/cli/src/skills.ts":
    "its comments say a skill is vendored, a word for skills and no copy",
  "packages/scripts/src/shadcn-css.ts": "its header template writes shadcn.css, which is pinned",
}

const SCANNED = /\.(?:css|js|jsonc|mjs|sh|ts|tsx|yml)$/

const unlisted = async (root: string, files: string[], list: Pin[]) => {
  const listed = new Set(list.map((entry) => entry.file))
  const found: string[] = []
  for (const file of files) {
    if (!SCANNED.test(file) || file.startsWith("tests/") || listed.has(file) || file in EXEMPT) {
      continue
    }
    if (COPY.test(await Bun.file(join(root, file)).text())) found.push(file)
  }
  return found
}

describe("copy markers", () => {
  const root = join(import.meta.dir, "../../../..")
  const tracked = () =>
    new TextDecoder()
      .decode(Bun.spawnSync(["git", "ls-files"], { cwd: root }).stdout)
      .split("\n")
      .filter(Boolean)

  test("every file that says it copies, ports, condenses or inlines outside code has a pins.json entry", async () => {
    expect(await unlisted(root, tracked(), pins as Pin[])).toEqual([])
  })

  test("every pinned file carries a copy phrase the scan reads", async () => {
    for (const entry of pins as Pin[]) {
      expect(COPY.test(await Bun.file(join(root, entry.file)).text())).toBe(true)
    }
  })

  test("a new copy with no entry is found", async () => {
    await withTree("// Copied from left-pad 1.3.0, MIT", async (root) => {
      expect(await unlisted(root, ["src/page.ts"], [])).toEqual(["src/page.ts"])
      expect(await unlisted(root, ["src/page.ts"], [pin])).toEqual([])
    })
  })
})
