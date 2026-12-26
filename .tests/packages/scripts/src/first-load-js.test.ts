import { beforeEach, expect, test } from "bun:test"

import { join } from "pathe"

import { checkJson } from "../../../../packages/scripts/src/sort-check"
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
  await write(
    ".next/server/app-paths-manifest.json",
    JSON.stringify({ "/(app)/page": "app/(app)/page.js", "/api/route": "app/api/route.js" }),
  )
  const page = {
    entryCSSFiles: { error: [{ path: "static/site.css" }], layout: [{ path: "static/site.css" }] },
  }
  await write(
    ".next/server/app/(app)/page_client-reference-manifest.js",
    `globalThis.__RSC_MANIFEST["/(app)/page"] = ${JSON.stringify(page)}`,
  )
})

test("prints each route's first-load JS and the CSS, and passes with no numbers recorded", async () => {
  await write(".next/static/board.js", noise(9000))
  const { exitCode, lines, stderr } = run("--check")
  expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: "" })
  expect(lines).toHaveLength(3)
  expect(lines[0]).toMatch(/^\/ +1\.0 KB +new$/)
  expect(lines[1]).toMatch(/^\/board +10\.\d KB +new$/)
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

test("counts each stylesheet once, and none that another build left behind", async () => {
  await write(".next/static/left.css", noise(9000))
  expect(run().lines.at(-1)).toMatch(/^all CSS +0\.5 KB +new$/)
})

test("prints a recorded route that the build no longer has as gone, beside the new one", async () => {
  run("--write", "the first sizes")
  const routes = [{ firstLoadChunkPaths: [".next/static/root.js"], route: "/desk" }]
  await write(".next/diagnostics/route-bundle-stats.json", JSON.stringify(routes))
  const { exitCode, lines } = run("--check")
  expect(exitCode).toBe(0)
  expect(lines[1]).toMatch(/^\/board +gone +3\.\d KB$/)
  expect(lines[2]).toMatch(/^\/desk +1\.0 KB +new$/)
})

test("records the sizes with their reason, and refuses with none", async () => {
  const numbers = Bun.file(join(root, "web/next/first-load.json"))
  for (const args of [
    ["--write"],
    ["--write", " "],
    ["--write", "--check"],
    ["--write", "--other"],
    ["--check", "--write", "why"],
  ])
    expect(run(...args).exitCode).toBe(1)
  expect(await numbers.exists()).toBe(false)
  run("--write", "a chart on the board")
  const { reason, sizes } = await Bun.file(join(root, "web/next/first-load.json")).json()
  expect(reason).toBe("a chart on the board")
  expect(Object.keys(sizes)).toEqual(["/", "/board", "all CSS"])
})

test("records the sizes in the order that lint:sort asks for", async () => {
  const routes = ["/[slug]", "/_not-found", "/a"].map((route) => ({
    firstLoadChunkPaths: [".next/static/root.js"],
    route,
  }))
  await write(".next/diagnostics/route-bundle-stats.json", JSON.stringify(routes))
  run("--write", "the first sizes")
  const text = await Bun.file(join(root, "web/next/first-load.json")).text()
  expect(checkJson("web/next/first-load.json", text)).toEqual([])
})
