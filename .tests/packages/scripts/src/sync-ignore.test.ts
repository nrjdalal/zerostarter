import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { root } from "../../../root"
import { tmpDir } from "../../../tmp"

const script = join(root, "packages/scripts/src/sync-ignore.ts")

// Runs the script in a scratch folder that holds only the given ignore files, so the checkout is never written.
const sync = async (gitignore: string, dockerignore?: string, ...args: string[]) => {
  const dir = tmpDir("sync-ignore")
  await Bun.write(join(dir, ".gitignore"), gitignore)
  if (dockerignore !== undefined) await Bun.write(join(dir, ".dockerignore"), dockerignore)
  const out = Bun.spawnSync([process.execPath, script, ...args], {
    cwd: dir,
    stderr: "pipe",
    stdout: "pipe",
  })
  const file = Bun.file(join(dir, ".dockerignore"))
  return {
    code: out.exitCode,
    stderr: out.stderr.toString(),
    written: (await file.exists()) ? await file.text() : undefined,
  }
}

const gitTail = "\n# git overrides\n!.env.example\n"
const dockerTail = "\n# docker overrides\n.git\n!**/.env.example\n"

describe("sync-ignore writes .dockerignore from .gitignore", () => {
  test("the checkout's .gitignore gives its .dockerignore, line for line", async () => {
    const gitignore = await Bun.file(join(root, ".gitignore")).text()
    // A Windows checkout holds .dockerignore with CRLF while the script writes LF, so the compare ignores CR as --check does.
    const dockerignore = (await Bun.file(join(root, ".dockerignore")).text()).replaceAll(
      "\r\n",
      "\n",
    )
    expect((await sync(gitignore)).written).toBe(dockerignore)
  })

  test("a folder pattern git matches at any depth gains **/, a slashless named folder too", async () => {
    expect((await sync(`node_modules/\n.next/\n.vercel\n${gitTail}`)).written).toBe(
      `**/node_modules/\n**/.next/\n**/.vercel\n${dockerTail}`,
    )
  })

  test("a pattern with a slash before its end stays as written, as git anchors it", async () => {
    const anchored = "web/next/content/docs/meta.json\n.claude/worktrees/\n/root-only/\n.yarn/*\n"
    expect((await sync(`${anchored}${gitTail}`)).written).toBe(`${anchored}${dockerTail}`)
  })

  test("env files in subfolders stay out of the Docker build, and .env.example goes in", async () => {
    const lines = (await Bun.file(join(root, ".dockerignore")).text()).split(/\r?\n/)
    expect(lines).toContain("**/.env*")
    expect(lines.indexOf("!**/.env.example")).toBeGreaterThan(lines.indexOf("**/.env*"))
    expect((await sync(`.env*\n${gitTail}`)).written).toBe(`**/.env*\n${dockerTail}`)
  })

  test("any other file pattern stays as written", async () => {
    const files = "*.pem\nnext-env.d.ts\n.DS_Store\n"
    expect((await sync(`${files}${gitTail}`)).written).toBe(`${files}${dockerTail}`)
  })

  test("a negation keeps its ! and follows the same rule", async () => {
    expect((await sync(`.yarn/*\n!.yarn/patches\n!keep/\n${gitTail}`)).written).toBe(
      `.yarn/*\n!.yarn/patches\n!**/keep/\n${dockerTail}`,
    )
  })

  test("comments, blank lines and a pattern already prefixed stay as written", async () => {
    const body = "# dependencies\n\n**/coverage/\n"
    expect((await sync(`${body}${gitTail}`)).written).toBe(`${body}${dockerTail}`)
  })

  test("the git-only tail gives way to the docker-only tail", async () => {
    expect((await sync(`dist/\n\n# git overrides\n!.env.example\n!git-only/\n`)).written).toBe(
      `**/dist/\n${dockerTail}`,
    )
  })

  test("a CRLF .gitignore, as a Windows checkout writes it, gives the same LF output", async () => {
    const crlf = `node_modules/\n.env*\n${gitTail}`.replaceAll("\n", "\r\n")
    expect((await sync(crlf)).written).toBe(`**/node_modules/\n**/.env*\n${dockerTail}`)
  })

  test("a .gitignore with no git tail fails and writes nothing", async () => {
    const out = await sync("dist/\n")
    expect(out.code).toBe(1)
    expect(out.stderr).toContain("# git overrides")
    expect(out.written).toBeUndefined()
  })
})

describe("sync-ignore --check", () => {
  test("passes on the checkout's own pair", async () => {
    const gitignore = await Bun.file(join(root, ".gitignore")).text()
    const dockerignore = await Bun.file(join(root, ".dockerignore")).text()
    expect(await sync(gitignore, dockerignore, "--check")).toEqual({
      code: 0,
      stderr: "",
      written: dockerignore,
    })
  })

  test("passes on a CRLF pair, as a Windows checkout holds it", async () => {
    const crlf = (text: string) => text.replaceAll("\n", "\r\n")
    const out = await sync(crlf(`dist/\n${gitTail}`), crlf(`**/dist/\n${dockerTail}`), "--check")
    expect(out.code).toBe(0)
  })

  test("fails on drift and writes nothing", async () => {
    const out = await sync(`dist/\n${gitTail}`, `dist/\n${dockerTail}`, "--check")
    expect(out.code).toBe(1)
    expect(out.stderr).toContain("bun run sync:ignore")
    expect(out.written).toBe(`dist/\n${dockerTail}`)
  })
})
