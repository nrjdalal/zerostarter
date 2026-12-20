import { expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { fromRoot } from "../../../root"

const script = fromRoot("packages/scripts/src/first-load-js.ts")

const manifest = (route: string, entryJSFiles: Record<string, string[]>) =>
  `globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};globalThis.__RSC_MANIFEST["${route}"] = ${JSON.stringify({ entryJSFiles })}`

test("prints each route's first-load JS, each file counted once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "first-load-js-"))
  try {
    const files = {
      "build-manifest.json": JSON.stringify({ rootMainFiles: ["static/root.js"] }),
      "server/app/(group)/board/page_client-reference-manifest.js": manifest(
        "/(group)/board/page",
        {
          layout: ["static/root.js", "static/layout.js"],
          page: ["static/layout.js", "static/page.js"],
        },
      ),
      "server/app/page_client-reference-manifest.js": manifest("/page", { page: [] }),
      "static/layout.js": "l".repeat(500),
      "static/page.js": "p".repeat(300),
      "static/root.js": "r".repeat(1000),
    }
    for (const [file, text] of Object.entries(files)) await Bun.write(join(dir, file), text)
    const out = Bun.spawnSync(["bun", script, dir], { stderr: "pipe" })
    expect(out.stderr.toString()).toBe("")
    const lines = out.stdout.toString().trim().split("\n")
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatch(/^\/ +1\.0 KB raw +\d+\.\d KB gzip$/)
    expect(lines[1]).toMatch(/^\/board +1\.8 KB raw +\d+\.\d KB gzip$/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
