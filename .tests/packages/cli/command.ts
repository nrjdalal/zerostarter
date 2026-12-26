import { writeFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { join } from "pathe"

import { git } from "../../git"

export const committedRepo = (dir: string): void => {
  git(dir, "init", "-q", "-b", "canary")
  git(dir, "config", "user.email", "t@t")
  git(dir, "config", "user.name", "t")
  writeFileSync(join(dir, "mine.txt"), "committed")
  git(dir, "add", "-A")
  git(dir, "commit", "-q", "-m", "init")
}

// WHY: help goes through console.log and the rest through process.stdout.write, so both are caught
export const capture = async (fn: () => unknown): Promise<{ error: string; out: string }> => {
  const chunks: string[] = []
  const write = process.stdout.write
  const log = console.log
  process.stdout.write = ((chunk: string | Uint8Array) => {
    chunks.push(String(chunk))
    return true
  }) as typeof process.stdout.write
  console.log = (...parts: unknown[]) => {
    chunks.push(`${parts.join(" ")}\n`)
  }
  let error = ""
  try {
    await fn()
  } catch (err) {
    error = err instanceof Error ? err.message : String(err)
  } finally {
    process.stdout.write = write
    console.log = log
  }
  return { error, out: stripVTControlCharacters(chunks.join("")) }
}
