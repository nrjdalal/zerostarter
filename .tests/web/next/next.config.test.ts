import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"

process.env.SKIP_ENV_VALIDATION = "true"

const dir = mkdtempSync(join(tmpdir(), "zs-agent-upgrade-"))
afterAll(() => rmSync(dir, { force: true, recursive: true }))

describe("web/next/next.config.ts", () => {
  test("next dev writes no upgrade block into AGENTS.md", async () => {
    const { default: config } = await import("../../../web/next/next.config")
    const next = createRequire(join(import.meta.dir, "../../../web/next/package.json"))
    const { syncAgentUpgradeForDev } = next("next/dist/server/lib/app-info-log")
    await syncAgentUpgradeForDev(dir, config.experimental?.agentUpgrade !== false)
    expect(await Bun.file(join(dir, "AGENTS.md")).exists()).toBe(false)
  })
})
