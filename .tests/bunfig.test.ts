import { describe, expect, test } from "bun:test"
import { join } from "node:path"

import { MIN_AGE_MS } from "../packages/scripts/src/sync-deps"

type Entry = [string, string, { optionalDependencies?: Record<string, string> }?]

const lock = Bun.JSONC.parse(await Bun.file(join(import.meta.dir, "../bun.lock")).text()) as {
  packages: Record<string, Entry>
}
const resolved = new Set(Object.values(lock.packages).map(([id]) => id))

describe("bunfig.toml", () => {
  // WHY: Bun leaves an optional package the release age blocks out of bun.lock with no error, so an exclude list that misses one ships Next without its native binary.
  test.each(["next", "@next/safe-image-optimization"])(
    "bun.lock holds every native binary %s pins",
    (name) => {
      const binaries = Object.entries(lock.packages[name]?.[2]?.optionalDependencies ?? {}).filter(
        ([dep]) => dep.startsWith("@next/"),
      )
      expect(binaries.length).toBeGreaterThan(0)
      expect(
        binaries.map(([dep, version]) => `${dep}@${version}`).filter((id) => !resolved.has(id)),
      ).toEqual([])
    },
  )

  test("sync:deps reads the same minimum package age", async () => {
    const { install } = Bun.TOML.parse(
      await Bun.file(join(import.meta.dir, "../bunfig.toml")).text(),
    ) as { install: { minimumReleaseAge: number } }
    expect(MIN_AGE_MS).toBe(install.minimumReleaseAge * 1000)
  })
})
