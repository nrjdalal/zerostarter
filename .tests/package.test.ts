import { expect, test } from "bun:test"

import { join } from "pathe"

import { git } from "./git"
import { root } from "./root"
import { tmpDir } from "./tmp"

// WHY: `bun run test` runs `./.tests` alone, so a test file anywhere else, such as one a branch from before the move added under tests/, never runs and never fails.
test("every tracked test file sits under .tests/, the folder bun run test runs", () => {
  const tracked = git(root, "ls-files", "-z", "*.test.ts", "*.test.tsx").split("\0").filter(Boolean)
  expect(tracked.length).toBeGreaterThan(0)
  expect(tracked.filter((file) => !file.startsWith(".tests/"))).toEqual([])
})

test("every file sort-exceptions.json names is tracked here, so sort-check skips none of its entries", async () => {
  const exceptions = await Bun.file(join(root, "packages/scripts/src/sort-exceptions.json")).json()
  const tracked = git(root, "ls-files", "-z").split("\0")
  expect(exceptions.filter((e: { path: string }) => !tracked.includes(e.path))).toEqual([])
})

const bunVersion = async () => {
  const { packageManager } = await Bun.file(join(root, "package.json")).json()
  const version = /^bun@(\d+\.\d+\.\d+)$/.exec(packageManager)?.[1]
  expect(version).toBeDefined()
  return version
}

test("both Dockerfiles build on the Bun that packageManager names", async () => {
  const version = await bunVersion()
  for (const dockerfile of ["api/hono/Dockerfile", "web/next/Dockerfile"]) {
    const tags = Array.from(
      (await Bun.file(join(root, dockerfile)).text()).matchAll(/^FROM oven\/bun:(\S+)/gm),
      (match) => match[1],
    )
    expect(tags.length).toBeGreaterThan(0)
    expect(tags).toEqual(tags.map(() => `${version}-alpine`))
  }
})

test("a project whose one test has no tsconfig.json and is not end-to-end passes check-types:tests and test:e2e", async () => {
  const { scripts } = await Bun.file(join(root, "package.json")).json()
  const dir = tmpDir("first-test")
  await Bun.write(join(dir, "package.json"), JSON.stringify({ scripts }))
  await Bun.write(join(dir, ".tests/first.test.ts"), "")
  // WHY: bun run uses Bun's own shell on Windows and the system's elsewhere, and the two read an empty $(find) apart
  for (const flags of [[], ["--shell=bun"]])
    for (const script of ["check-types:tests", "test:e2e"]) {
      const command = [process.execPath, "run", ...flags, script]
      const run = Bun.spawnSync(command, { cwd: dir, stderr: "pipe" })
      expect({ code: run.exitCode, flags, script }).toEqual({ code: 0, flags, script })
    }
})
