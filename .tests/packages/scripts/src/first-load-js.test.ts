import { beforeEach, expect, test } from "bun:test"

import { join } from "pathe"

import { fromRoot } from "../../../root"
import { tmpDir } from "../../../tmp"

const script = fromRoot("packages/scripts/src/first-load-js.ts")

let root: string
const write = (path: string, text: string | Uint8Array) =>
  Bun.write(join(root, "web/next", path), text)
const run = (...args: string[]) => {
  const { exitCode, stderr, stdout } = Bun.spawnSync([process.execPath, script, ...args], {
    cwd: root,
    stderr: "pipe",
  })
  return { exitCode, lines: stdout.toString().trimEnd().split("\n"), stderr: stderr.toString() }
}
// WHY: random bytes, since gzip shrinks a repeated letter to nothing
const noise = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes))

beforeEach(async () => {
  root = tmpDir("first-load-js")
  const routes = [
    { firstLoadChunkPaths: [".next/static/root.js"], route: "/" },
    { firstLoadChunkPaths: [".next/static/root.js", ".next/static/board.js"], route: "/board" },
  ]
  await write(".next/diagnostics/route-bundle-stats.json", JSON.stringify(routes))
  await write(".next/static/root.js", noise(1000))
  await write(".next/static/board.js", noise(2000))
  await write(".next/static/site.css", noise(500))
})

test("prints each route's first-load JS and the CSS, and passes with no numbers recorded", () => {
  const { exitCode, lines, stderr } = run("--check")
  expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: "" })
  expect(lines).toHaveLength(3)
  expect(lines[0]).toMatch(/^\/ +1\.0 KB +new$/)
  expect(lines[1]).toMatch(/^\/board +3\.\d KB +new$/)
  expect(lines[2]).toMatch(/^all CSS +0\.5 KB +new$/)
})

test("fails on a route more than 8 KB over its number, and names that route alone", async () => {
  expect(run("--write", "the first sizes").exitCode).toBe(0)
  await write(".next/static/board.js", noise(9500))
  expect(run("--check").exitCode).toBe(0)
  await write(".next/static/board.js", noise(10_500))
  const { exitCode, lines, stderr } = run("--check")
  expect(exitCode).toBe(1)
  const over = lines.filter((line) => line.endsWith("OVER"))
  expect(over).toHaveLength(1)
  expect(over[0]).toStartWith("/board ")
  expect(stderr).toContain(`bun run first-load-js --write "<reason>"`)
})

test("records the sizes with their reason, and refuses with none", async () => {
  const numbers = Bun.file(join(root, "web/next/first-load.json"))
  expect(run("--write").exitCode).toBe(1)
  expect(await numbers.exists()).toBe(false)
  run("--write", "a chart on the board")
  const { reason, sizes } = await Bun.file(join(root, "web/next/first-load.json")).json()
  expect(reason).toBe("a chart on the board")
  expect(Object.keys(sizes)).toEqual(["/", "/board", "all CSS"])
})
