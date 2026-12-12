import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { PassThrough } from "node:stream"

import { promptConfirm, promptMultiselect } from "../../../../../packages/cli/bin/commands/_prompt"

type Tty = { isTTY?: boolean }

// Force the non-interactive branch so the test never blocks on raw-mode stdin when bun test runs in a real terminal. Best-effort: piped streams (CI) already report isTTY false but expose it read-only, so swallow that assignment and rely on the already-non-interactive streams there.
const setTty = (out: boolean | undefined, inp: boolean | undefined): void => {
  try {
    ;(process.stdout as Tty).isTTY = out
    ;(process.stdin as Tty).isTTY = inp
  } catch {
    // isTTY is read-only on piped streams (CI); they are already non-interactive, so no override is needed there.
  }
}

describe("promptMultiselect (non-interactive)", () => {
  let stdout: boolean | undefined
  let stdin: boolean | undefined
  beforeEach(() => {
    stdout = process.stdout.isTTY
    stdin = process.stdin.isTTY
    setTty(false, false)
  })
  afterEach(() => {
    setTty(stdout, stdin)
  })

  test("echoes and returns the pre-checked defaults", async () => {
    const result = await promptMultiselect("Which features?", [
      { checked: true, label: "API docs", value: "apiDocs" },
      { checked: false, label: "Blog", value: "blog" },
      { checked: true, label: "Docs", value: "docs" },
    ])
    expect(result).toEqual(["apiDocs", "docs"])
  })

  test("returns [] when nothing is pre-checked", async () => {
    const result = await promptMultiselect("Which features?", [
      { checked: false, label: "A", value: "a" },
      { checked: false, label: "B", value: "b" },
    ])
    expect(result).toEqual([])
  })

  test("returns [] for an empty option list", async () => {
    expect(await promptMultiselect("Which features?", [])).toEqual([])
  })
})

const withTerminal = async <T>(prompt: () => Promise<T>, chunks: string[]): Promise<T> => {
  const fake = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => fake })
  const stdin = Object.getOwnPropertyDescriptor(process, "stdin")
  const isTTY = process.stdout.isTTY
  const write = process.stdout.write
  Object.defineProperty(process, "stdin", { configurable: true, value: fake })
  Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true })
  process.stdout.write = () => true
  try {
    const result = prompt()
    for (const chunk of chunks) fake.write(chunk)
    return await result
  } finally {
    if (stdin) Object.defineProperty(process, "stdin", stdin)
    Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: isTTY })
    process.stdout.write = write
  }
}

const features = [
  { checked: false, label: "API docs", value: "apiDocs" },
  { checked: false, label: "Blog", value: "blog" },
  { checked: false, label: "Docs", value: "docs" },
]

describe("promptMultiselect (interactive)", () => {
  test("reads an arrow key split over two chunks as one keypress", async () => {
    const picked = await withTerminal(
      () => promptMultiselect("Which features?", features),
      ["\x1b[", "B", " ", "\r"],
    )
    expect(picked).toEqual(["blog"])
  })

  test("reads a pasted run of keys as single keypresses", async () => {
    const picked = await withTerminal(
      () => promptMultiselect("Which features?", features),
      ["\x1b[B\x1b[B k \r"],
    )
    expect(picked).toEqual(["docs", "blog"])
  })
})

describe("promptConfirm (interactive)", () => {
  test("toggles on an arrow key split over two chunks", async () => {
    expect(await withTerminal(() => promptConfirm("Continue?", true), ["\x1b[", "C", "\r"])).toBe(
      false,
    )
  })
})
