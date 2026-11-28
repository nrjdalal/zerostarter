import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  applyForceShell,
  escapeArgument,
  escapeFile,
  nanoSpawn,
  SubprocessError,
} from "../../../../../packages/cli/src/vendor/nano-spawn"

test("nanoSpawn captures stdout on success", async () => {
  const { stdout } = await nanoSpawn("node", ["-e", "process.stdout.write('hi')"], {
    stdio: ["ignore", "pipe", "pipe"],
  })
  expect(stdout).toBe("hi")
})

test("nanoSpawn rejects with stdout/stderr and exitCode on a non-zero exit", async () => {
  try {
    await nanoSpawn("node", ["-e", "process.stderr.write('boom'); process.exit(3)"], {
      stdio: ["ignore", "pipe", "pipe"],
    })
    throw new Error("expected a rejection")
  } catch (err) {
    expect(err).toBeInstanceOf(SubprocessError)
    const e = err as SubprocessError
    expect(e.exitCode).toBe(3)
    expect(e.stderr).toContain("boom")
    // the message carries the full command line, not just the binary
    expect(e.message).toContain("node -e")
  }
})

test("nanoSpawn rejects for a missing binary", async () => {
  await expect(
    nanoSpawn("zs-nonexistent-binary-xyz", ["--version"], { stdio: "ignore" }),
  ).rejects.toBeInstanceOf(SubprocessError)
})

// The Windows shim is gated on process.platform, so its escaping never runs on CI; assert it directly with an injected platform.
test("escapeFile escapes cmd.exe meta chars, leaves plain text", () => {
  expect(escapeFile("plain-text")).toBe("plain-text")
  expect(escapeFile("a b")).toBe("a^ b")
  expect(escapeFile("a&b|c>d")).toBe("a^&b^|c^>d")
})

test("escapeArgument leaves a plain argument as it is", () => {
  expect(escapeArgument("x")).toBe("x")
  expect(escapeArgument("--bun")).toBe("--bun")
})

test("escapeArgument quotes an empty argument, so it is not dropped", () => {
  expect(escapeArgument("")).toBe('""')
})

test("escapeArgument quotes and doubles a trailing backslash", () => {
  expect(escapeArgument("C:\\dir\\")).toBe('"C:\\dir\\\\"')
})

test("escapeArgument doubles a quote, and the backslashes before it", () => {
  expect(escapeArgument('a"b')).toBe('"a""b"')
  expect(escapeArgument('a\\"b')).toBe('"a\\\\""b"')
})

test("escapeArgument turns a percent sign into a literal one", () => {
  expect(escapeArgument("50%")).toBe('"50%%cd:~,%"')
})

test("escapeArgument quotes an argument with a space", () => {
  expect(escapeArgument("a b")).toBe('"a b"')
})

test("applyForceShell is a passthrough off Windows", async () => {
  const [file, args, options] = await applyForceShell("bunx", ["--bun", "gitpick"], {}, false)
  expect(file).toBe("bunx")
  expect(args).toEqual(["--bun", "gitpick"])
  expect(options.shell).toBeUndefined()
})

test("applyForceShell shells and escapes a non-exe file on Windows", async () => {
  const [file, args, options] = await applyForceShell("some.cmd", ["a b", "x&y"], {}, true)
  expect(options.shell).toBe(true)
  expect(file).toBe(escapeFile("some.cmd"))
  expect(args).toEqual([escapeArgument("a b"), escapeArgument("x&y")])
})

test("applyForceShell resolves a relative PATH entry from the subprocess's cwd", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nano-spawn-"))
  try {
    mkdirSync(join(dir, "bin"))
    writeFileSync(join(dir, "bin", "tool.exe"), "")
    const [file, , options] = await applyForceShell(
      "tool",
      [],
      { cwd: dir, env: { PATH: "bin" } },
      true,
    )
    expect(file).toBe("tool")
    expect(options.shell).toBeUndefined()
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})

test("applyForceShell reads a relative cwd once, not twice", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nano-spawn-"))
  const previous = process.cwd()
  try {
    mkdirSync(join(dir, "sub"))
    writeFileSync(join(dir, "sub", "tool.exe"), "")
    process.chdir(dir)
    const [file, , options] = await applyForceShell(
      "tool",
      [],
      { cwd: "sub", env: { PATH: "" } },
      true,
    )
    expect(file).toBe("tool")
    expect(options.shell).toBeUndefined()
  } finally {
    process.chdir(previous)
    rmSync(dir, { force: true, recursive: true })
  }
})

test("applyForceShell hands a shell its options without an inherited prototype", async () => {
  const [, , options] = await applyForceShell("some.cmd", [], {}, true)
  expect(options.shell).toBe(true)
  expect(Object.getPrototypeOf(options)).toBeNull()
})
