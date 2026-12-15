import { expect, test } from "bun:test"

import { join } from "pathe"

const root = join(import.meta.dir, "..")

// WHY: `bun run test` runs `./.tests` alone, so a test file anywhere else, such as one a branch from before the move added under tests/, never runs and never fails.
test("every tracked test file sits under .tests/, the folder bun run test runs", () => {
  const tracked = Bun.spawnSync(["git", "ls-files", "-z", "*.test.ts", "*.test.tsx"], { cwd: root })
    .stdout.toString()
    .split("\0")
    .filter(Boolean)
  expect(tracked.length).toBeGreaterThan(0)
  expect(tracked.filter((file) => !file.startsWith(".tests/"))).toEqual([])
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

test("every setup-bun step reads its Bun from packageManager, so no workflow names a version", async () => {
  const workflows = Array.from(new Bun.Glob(".github/workflows/*.yml").scanSync(root))
  expect(workflows.length).toBeGreaterThan(0)
  const pinned = []
  for (const workflow of workflows)
    if (/^\s*bun-version(-file)?\s*:/m.test(await Bun.file(join(root, workflow)).text()))
      pinned.push(workflow)
  expect(pinned).toEqual([])
})
