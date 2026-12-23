import { describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, symlinkSync } from "node:fs"

import { dirname, join } from "pathe"

import { git } from "../../../git"
import { fromRoot, root } from "../../../root"
import { tmpDir } from "../../../tmp"

const script = fromRoot("packages", "scripts", "src", "sync-config.ts")

const run = (cwd: string, ...args: string[]) => {
  const out = Bun.spawnSync([process.execPath, script, ...args], {
    cwd,
    stderr: "pipe",
    stdout: "pipe",
  })
  return { code: out.exitCode, stderr: out.stderr.toString() }
}

// The paths a fork drops, read from the starter's own .gitpickignore so the fork case follows the real boundary.
const forkExcludes = (await Bun.file(join(root, ".gitpickignore")).text())
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
const inFork = (file: string) =>
  !forkExcludes.some((path) => (path.endsWith("/") ? file.startsWith(path) : file === path))

// A copy of every file the sync reads, so a hand edit there never touches the checkout.
const withCopy = async (
  body: (dir: string) => Promise<void> | void,
  keep: (file: string) => boolean = () => true,
) => {
  const dir = tmpDir("sync-config")
  const files = git(
    root,
    "ls-files",
    "*package.json",
    "*tsconfig.json",
    "packages/scripts/src/sync-config/",
  )
    .split("\n")
    .filter((file) => file && keep(file))
  for (const file of files) {
    mkdirSync(join(dir, dirname(file)), { recursive: true })
    cpSync(join(root, file), join(dir, file))
  }
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"))
  await body(dir)
}

describe("sync:config --check", () => {
  test("passes on the synced tree", () => {
    expect(run(root, "--check")).toEqual({ code: 0, stderr: "" })
  })

  test("passes on a new project, which takes neither packages/cli, its tests nor their patches", () =>
    withCopy((dir) => {
      expect(run(dir, "--check")).toEqual({ code: 0, stderr: "" })
    }, inFork))

  test("passes on a project that deleted .tests/", () =>
    withCopy(
      (dir) => {
        expect(run(dir, "--check")).toEqual({ code: 0, stderr: "" })
      },
      (file) => !file.startsWith(".tests/"),
    ))

  // The backslash folder name holds as one segment on posix alone; win32 joins it onto the twin, so the synthetic shape cannot be built there and the synced-tree test covers real win32 scan output.
  test.skipIf(process.platform === "win32")(
    "compares and names win32-shaped paths with forward slashes",
    () =>
      withCopy(async (dir) => {
        // A folder name carrying a backslash, beside its twin at the split path, stands in for the backslash paths the scan hands back on Windows: the normalized key reads the twin. Its path is built by hand, since pathe's join reads the backslash as a separator. The patch's check-types holds only while the patch is found, as web/next's is on posix.
        const template = (await Bun.file(
          join(dir, "packages/scripts/src/sync-config/template.json"),
        ).json()) as {
          package: { devDependencies?: Record<string, string>; scripts: Record<string, string> }
          tsconfig: Record<string, unknown>
        }
        const pkg = {
          ...template.package,
          scripts: { ...template.package.scripts, "check-types": "fake patched command" },
        }
        for (const name of ["packages/fake/pkg", "packages/fake\\pkg"]) {
          mkdirSync(`${dir}/${name}`, { recursive: true })
          await Bun.write(`${dir}/${name}/package.json`, JSON.stringify(pkg))
          await Bun.write(`${dir}/${name}/tsconfig.json`, JSON.stringify(template.tsconfig))
        }
        await Bun.write(
          join(dir, "packages/scripts/src/sync-config/packages-fake-pkg.json"),
          JSON.stringify({ package: { scripts: { "check-types": "fake patched command" } } }),
        )
        expect(run(dir, "--check")).toEqual({ code: 0, stderr: "" })
        const file = join(dir, "packages/env/tsconfig.json")
        const config = await Bun.file(file).json()
        config.compilerOptions.strict = false
        await Bun.write(file, JSON.stringify(config, null, 2))
        const { code, stderr } = run(dir, "--check")
        expect(code).toBe(1)
        expect(stderr).toContain("packages/env/tsconfig.json")
        expect(stderr).not.toContain("fake\\pkg")
      }),
  )

  test("fails naming a hand-edited tsconfig", () =>
    withCopy(async (dir) => {
      const file = join(dir, "packages/db/tsconfig.json")
      const config = await Bun.file(file).json()
      config.compilerOptions.strict = false
      await Bun.write(file, JSON.stringify(config, null, 2))
      const { code, stderr } = run(dir, "--check")
      expect(code).toBe(1)
      expect(stderr).toContain("packages/db/tsconfig.json")
      expect(stderr).not.toContain("packages/env/tsconfig.json")
    }))

  test("fails naming a package.json whose type-check dependency went missing", () =>
    withCopy(async (dir) => {
      const file = join(dir, "packages/env/package.json")
      const pkg = await Bun.file(file).json()
      delete pkg.devDependencies.typescript
      await Bun.write(file, JSON.stringify(pkg, null, 2))
      const { code, stderr } = run(dir, "--check")
      expect(code).toBe(1)
      expect(stderr).toContain("packages/env/package.json")
    }))

  test("fails naming a patch that matches no target", () =>
    withCopy(async (dir) => {
      await Bun.write(join(dir, "packages/scripts/src/sync-config/packages-gone.json"), "{}")
      const { code, stderr } = run(dir, "--check")
      expect(code).toBe(1)
      expect(stderr).toContain("packages/scripts/src/sync-config/packages-gone.json")
    }))
})

describe("sync:config on a patch that does not parse", () => {
  for (const args of [["--check"], []])
    test(`${["sync:config", ...args].join(" ")} exits 1 naming the patch and writes nothing`, () =>
      withCopy(async (dir) => {
        await Bun.write(
          join(dir, "packages/scripts/src/sync-config/web-next.json"),
          '{ "tsconfig": {}, }',
        )
        const file = join(dir, "web/next/tsconfig.json")
        const before = await Bun.file(file).text()
        const { code, stderr } = run(dir, ...args)
        expect(code).toBe(1)
        expect(stderr).toContain("packages/scripts/src/sync-config/web-next.json")
        expect(await Bun.file(file).text()).toBe(before)
      }))
})

describe("sync:config", () => {
  test("rewrites a drifted or missing file from the template and its patch, null removing a key", () =>
    withCopy(async (dir) => {
      await Bun.write(
        join(dir, "packages/scripts/src/sync-config/packages-cli.json"),
        JSON.stringify({ tsconfig: { compilerOptions: { paths: null, types: ["node"] } } }),
      )
      const file = join(dir, "packages/cli/tsconfig.json")
      await Bun.write(file, JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }))
      await Bun.file(join(dir, "packages/db/tsconfig.json")).delete()
      expect(run(dir).code).toBe(0)
      const written = await Bun.file(file).json()
      expect(written.extends).toBe("@packages/tooling/tsconfig.json")
      expect(written.compilerOptions).toEqual({ types: ["node"] })
      expect(run(dir, "--check")).toEqual({ code: 0, stderr: "" })
    }))
})
