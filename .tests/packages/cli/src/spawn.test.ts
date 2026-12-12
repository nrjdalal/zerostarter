import { afterAll, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { delimiter, join } from "pathe"

import { ok, printError, run, runTail } from "../../../../packages/cli/src/spawn"

// WHY: a node on PATH that answers after a minute stands in for a cold binary under load; every spawn here runs process.execPath, so none waits on one.
const slowBin = mkdtempSync(join(tmpdir(), "zs-slow-node-"))
writeFileSync(join(slowBin, "node"), "#!/bin/sh\nsleep 60\n", { mode: 0o755 })
const path = process.env.PATH
process.env.PATH = `${slowBin}${delimiter}${path}`
afterAll(() => {
  process.env.PATH = path
  rmSync(slowBin, { force: true, recursive: true })
})

const captureStream = async (
  stream: NodeJS.WriteStream,
  fn: () => void | Promise<void>,
  tty?: { columns: number },
): Promise<string> => {
  const writes: string[] = []
  const origWrite = stream.write.bind(stream)
  const origIsTTY = stream.isTTY
  const origCols = stream.columns
  stream.write = (chunk: unknown): boolean => {
    writes.push(String(chunk))
    return true
  }
  if (tty) {
    Object.defineProperty(stream, "isTTY", { configurable: true, value: true })
    Object.defineProperty(stream, "columns", { configurable: true, value: tty.columns })
  }
  try {
    await fn()
  } finally {
    stream.write = origWrite
    Object.defineProperty(stream, "isTTY", { configurable: true, value: origIsTTY })
    Object.defineProperty(stream, "columns", { configurable: true, value: origCols })
  }
  return writes.join("")
}

test("ok is true for a command that exits 0, false for a missing binary", async () => {
  expect(await ok(process.execPath, ["--version"])).toBe(true)
  expect(await ok("zerostarter-nonexistent-binary-xyz", ["--version"])).toBe(false)
})

test("run captures stdout and rejects (with stdout/stderr) on a non-zero exit", async () => {
  expect((await run(process.execPath, ["-e", "process.stdout.write('hi')"])).trim()).toBe("hi")
  try {
    await run(process.execPath, ["-e", "process.stderr.write('boom'); process.exit(3)"])
    throw new Error("expected run to reject")
  } catch (err) {
    const e = err as { exitCode?: number; stderr?: string }
    expect(e.exitCode).toBe(3)
    expect(e.stderr).toContain("boom")
  }
})

test("runTail draws a rolling window on a TTY, then collapses to the summary", async () => {
  const stdout = process.stdout
  const writes: string[] = []
  const origWrite = stdout.write.bind(stdout)
  const origIsTTY = stdout.isTTY
  const origCols = stdout.columns
  stdout.write = (chunk: unknown): boolean => {
    writes.push(String(chunk))
    return true
  }
  Object.defineProperty(stdout, "isTTY", { configurable: true, value: true })
  Object.defineProperty(stdout, "columns", { configurable: true, value: 80 })
  try {
    await runTail(
      process.execPath,
      [
        "-e",
        "for (let i = 0; i < 8; i++) console.log('pkg ' + i); console.log('42 packages installed')",
      ],
      {
        done: "Installed dependencies",
        label: "Installing",
        lines: 5,
      },
    )
  } finally {
    stdout.write = origWrite
    Object.defineProperty(stdout, "isTTY", { configurable: true, value: origIsTTY })
    Object.defineProperty(stdout, "columns", { configurable: true, value: origCols })
  }
  const all = writes.join("")
  // oxlint-disable-next-line no-control-regex -- the redraw is an ANSI escape, ESC by design
  expect(all).toMatch(/\[\d+A/) // cursor-up: the window was redrawn in place
  expect(all).toContain("[?7l") // auto-wrap disabled so a wide/long line can't wrap and grow the window
  expect(all).toContain("[?7h") // and re-enabled afterwards
  expect(all).toContain("pkg 0") // intermediate lines were rendered
  const finalFrame = all.slice(all.lastIndexOf("[0J") + 3)
  expect(finalFrame).toContain("Installed dependencies") // the done label header
  expect(finalFrame).toContain("pkg 7") // tail retained, not erased
  expect(finalFrame).toContain("42 packages installed") // and the last output line lands in the tail
})

// Run a failing node script that writes $ZS_TEST_STDERR to stderr, and return the rejection. The marker is passed via env (not the -e source) so it appears only in the child's captured stderr, never echoed in the SubprocessError's command message.
const failWithStderr = async (marker: string): Promise<unknown> => {
  process.env.ZS_TEST_STDERR = marker
  try {
    await run(process.execPath, [
      "-e",
      "process.stderr.write(process.env.ZS_TEST_STDERR + '\\n'); process.exit(1)",
    ])
  } catch (err) {
    return err
  } finally {
    delete process.env.ZS_TEST_STDERR
  }
  throw new Error("expected the subprocess to reject")
}

test("printError shows the message, plus a failed subprocess's captured stderr the bare message omits", async () => {
  const caught = await failWithStderr("fatal: repository not found")
  const out = await captureStream(process.stderr, () => {
    printError(new Error("plain boom"))
    printError(caught)
  })
  expect(out).toContain("plain boom")
  expect(out).toContain("Command failed with exit code 1") // the subprocess message
  expect(out).toContain("fatal: repository not found") // and the real cause, recovered from its stderr
})

test("printError does not repeat output runTail already dumped", async () => {
  process.env.ZS_TEST_STDERR = "kaboom-tail-marker"
  let caught: unknown
  await captureStream(
    process.stdout,
    async () => {
      try {
        await runTail(
          process.execPath,
          ["-e", "process.stderr.write(process.env.ZS_TEST_STDERR + '\\n'); process.exit(1)"],
          { done: "done", label: "Working" },
        )
      } catch (err) {
        caught = err
      }
    },
    { columns: 80 },
  )
  delete process.env.ZS_TEST_STDERR
  const out = await captureStream(process.stderr, () => printError(caught))
  expect(out).toContain("Command failed") // the message still prints
  expect(out).not.toContain("kaboom-tail-marker") // but the tail is not repeated (runTail already showed it)
})

test("printError's tail is guarded on stderr's TTY state, not stdout's", async () => {
  const caught = await failWithStderr("guarded-tail-marker")
  const so = process.stdout
  const se = process.stderr
  const soTTY = so.isTTY
  const seTTY = se.isTTY
  const writes: string[] = []
  const origWrite = se.write.bind(se)
  se.write = (chunk: unknown): boolean => {
    writes.push(String(chunk))
    return true
  }
  // stdout a TTY, stderr piped: the stderr-bound dimErr must emit no codes (a stdout-bound dim would).
  Object.defineProperty(so, "isTTY", { configurable: true, value: true })
  Object.defineProperty(se, "isTTY", { configurable: true, value: false })
  try {
    printError(caught)
  } finally {
    se.write = origWrite
    Object.defineProperty(so, "isTTY", { configurable: true, value: soTTY })
    Object.defineProperty(se, "isTTY", { configurable: true, value: seTTY })
  }
  const out = writes.join("")
  expect(out).toContain("guarded-tail-marker") // the tail still prints
  expect(out).not.toContain("\x1b[2m") // but with no dim escape, since stderr isn't a TTY
})
