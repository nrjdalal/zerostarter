import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"

import { join } from "pathe"

import { FEATURE_DEFS, init } from "../../../../../packages/cli/bin/commands/init"
import { DEFAULT_FEATURES } from "../../../../../packages/cli/src/templates"
import type { FeatureFlags } from "../../../../../packages/cli/src/templates"
import { git } from "../../../../git"
import { fromRoot } from "../../../../root"
import { tmpDir } from "../../../../tmp"

const chosen = (over: Partial<FeatureFlags>) => ({ ...DEFAULT_FEATURES, ...over })
const planLine = (over: Partial<FeatureFlags> = {}) =>
  `features: ${Object.entries(chosen(over))
    .filter(([, on]) => on)
    .map(([key]) => key)
    .sort()
    .join(", ")}`
const offByDefault = FEATURE_DEFS.filter((f) => !DEFAULT_FEATURES[f.value]).map((f) => f.flag)

const env = { ...process.env }

afterEach(() => {
  process.env = { ...env }
})

const planFor = async (args: string[], setup?: (dir: string) => void): Promise<string> => {
  const dir = tmpDir("init")
  if (setup) setup(dir)
  const lines: string[] = []
  const original = console.log
  console.log = (...parts: unknown[]) => {
    lines.push(parts.join(" "))
  }
  try {
    await init([dir, ...args, "--dry-run"])
  } finally {
    console.log = original
  }
  return lines.join("\n")
}

const scaffoldCheckout = (dir: string): void => {
  mkdirSync(join(dir, "packages/config/src"), { recursive: true })
  writeFileSync(join(dir, "packages/config/src/site.ts"), "// site")
}

describe("init --dry-run plan", () => {
  test("defaults to fetching main", async () => {
    expect(await planFor([])).toContain("fetch main")
  })

  test("--canary plans a canary fetch", async () => {
    expect(await planFor(["--canary"])).toContain("fetch canary")
  })

  test("--canary on an existing checkout is noted as ignored (in place)", async () => {
    const out = await planFor(["--canary"], scaffoldCheckout)
    expect(out).toContain("mode:     in place")
    expect(out).toContain("--canary ignored")
  })

  test("an in-place plan without --canary shows no note", async () => {
    const out = await planFor([], scaffoldCheckout)
    expect(out).toContain("mode:     in place")
    expect(out).not.toContain("--canary ignored")
  })

  test("defaults to the on-by-default features (waitlist off)", async () => {
    const out = await planFor([])
    expect(out).toContain(planLine())
    // toContain is a prefix match, so assert waitlist is actually absent.
    expect(out).not.toContain("waitlist")
  })

  test("--no-blog drops the blog from the plan", async () => {
    const out = await planFor(["--no-blog"])
    expect(out).toContain(planLine({ blog: false }))
    expect(out).not.toContain("waitlist")
  })

  test("--organizations adds organizations to the plan", async () => {
    const out = await planFor(["--organizations"])
    expect(out).toContain(planLine({ organizations: true }))
  })

  test("--waitlist adds the waitlist to the plan", async () => {
    const out = await planFor(["--waitlist"])
    expect(out).toContain(planLine({ waitlist: true }))
  })

  // --allowlist was in FEATURE_DEFS and in the docs while the parser had never heard of it, so the documented command died on "Unknown option". The parser and the help are now built from that list; these hold them to it.
  test("--allowlist adds the allowlist to the plan", async () => {
    const plan = await planFor(["--allowlist"])
    expect(plan).toContain(planLine({ allowlist: true }))
  })

  test("the parser accepts both forms of every feature flag", async () => {
    const exit = process.exit
    process.exit = ((code?: number) => {
      throw new Error(`the parser rejected a flag and exited ${code}`)
    }) as typeof process.exit
    try {
      for (const { flag } of FEATURE_DEFS) {
        expect(await planFor([`--${flag}`])).toContain("features:")
        expect(await planFor([`--no-${flag}`])).toContain("features:")
      }
    } finally {
      process.exit = exit
    }
  })

  test("--help names both forms of every feature flag, and which are off by default", async () => {
    const help = await planFor(["--help"])
    for (const { flag } of FEATURE_DEFS) {
      expect(help).toContain(`--${flag},`)
      expect(help).toContain(`--no-${flag}`)
    }
    expect(help).toContain(`except ${new Intl.ListFormat("en-GB").format(offByDefault)}`)
  })

  test("--no-blog wins over --blog (--no- takes precedence)", async () => {
    const out = await planFor(["--blog", "--no-blog"])
    expect(out).toContain(planLine({ blog: false }))
  })
})

test("init with no git identity names both commands and writes nothing", async () => {
  const dir = tmpDir("init-identity")
  writeFileSync(join(dir, "gitconfig"), "[user]\n  useConfigOnly = true\n")
  process.env.GIT_CONFIG_GLOBAL = join(dir, "gitconfig")
  process.env.GIT_AUTHOR_NAME = "author alone"
  process.env.GIT_AUTHOR_EMAIL = "author@example.com"
  // WHY: the folder around the new project has an identity of its own, which the new repo does not get.
  git(dir, "init", "-q")
  git(dir, "config", "user.name", "outer")
  git(dir, "config", "user.email", "outer@example.com")

  const refusal = init([join(dir, "my-app"), "--yes"])
  await expect(refusal).rejects.toThrow('git config --global user.name "Your Name"')
  await expect(refusal).rejects.toThrow('git config --global user.email "you@example.com"')
  expect(existsSync(join(dir, "my-app"))).toBe(false)
})

describe("insideExistingProject", () => {
  // WHY: a walk that never reaches its root spins in a sync loop no test timeout can stop, so it runs in a child with a kill timer.
  test("a Windows drive root ends the walk up", () => {
    const script = `import { insideExistingProject } from ${JSON.stringify(fromRoot("packages/cli/bin/commands/init.ts"))}\nconsole.log(insideExistingProject("C:\\\\"))`
    const proc = Bun.spawnSync([process.execPath, "-e", script], {
      stderr: "pipe",
      stdout: "pipe",
      timeout: 3_000,
    })
    expect(proc.stdout.toString().trim()).toBe("null")
  })
})
