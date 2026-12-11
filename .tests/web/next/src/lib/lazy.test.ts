import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { withChunkReload } from "../../../../../web/next/src/lib/lazy"

const chunkError = () =>
  Object.assign(new Error("Failed to load chunk /a.js"), { name: "ChunkLoadError" })

describe("withChunkReload", () => {
  test("reloads the page once on a chunk that fails to load, and never settles meanwhile", async () => {
    let reloads = 0
    const load = withChunkReload(
      () => Promise.reject(chunkError()),
      () => reloads++,
    )
    const settled = await Promise.race([
      load().then(
        () => "settled",
        () => "settled",
      ),
      new Promise((resolve) => setTimeout(() => resolve("pending"), 50)),
    ])
    expect(settled).toBe("pending")
    expect(reloads).toBe(1)
  })

  test("passes any other failure on, so a real bug still reaches the error boundary", async () => {
    let reloads = 0
    const load = withChunkReload(
      () => Promise.reject(new TypeError("boom")),
      () => reloads++,
    )
    await expect(load()).rejects.toThrow("boom")
    expect(reloads).toBe(0)
  })

  test("hands the module through when it loads", async () => {
    expect(await withChunkReload(() => Promise.resolve("module"))()).toBe("module")
  })
})

test("every dialog loaded on demand recovers from a failed chunk", async () => {
  const src = join(import.meta.dir, "../../../../../web/next/src")
  for (const [file, loader] of [
    ["components/common/access.tsx", "dynamic("],
    ["components/dashboard/sidebar.tsx", "lazy("],
    ["app/(console)/console/(access)/allowlist/components/data-table.tsx", "lazy("],
  ]) {
    const text = await Bun.file(join(src, file)).text()
    const call = text.slice(text.indexOf(`= ${loader}`))
    expect(call.slice(0, call.indexOf("import("))).toContain("withChunkReload(")
  }
})
