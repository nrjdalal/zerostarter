import { readFileSync } from "node:fs"

import { join, resolve } from "pathe"

// WHY: e2e legs pay about 100s of image build and start, so 90s of tests keeps a leg near 3 minutes
// WHY: a unit leg pays about 40s of install and build, so 120s of tests keeps a leg near 3 minutes
const BUDGETS_MS = { e2e: 90_000, unit: 120_000 }
const GLOBS = { e2e: ".tests/**/*.e2e.test.ts", unit: ".tests/**/*.test.{ts,tsx}" }

export const legCount = (
  timings: Record<string, number>,
  files: string[],
  budgetMs: number,
): number => {
  const known = files.flatMap((file) => (file in timings ? [timings[file] as number] : []))
  if (known.length === 0) return 1
  const mean = known.reduce((sum, ms) => sum + ms, 0) / known.length
  const total = files.reduce((sum, file) => sum + (timings[file] ?? mean), 0)
  return Math.min(files.length, Math.max(1, Math.ceil(total / budgetMs)))
}

const readTimings = (dir: string) => {
  const merged: Record<string, number> = {}
  for (const name of new Bun.Glob("**/*.json").scanSync({ cwd: dir })) {
    const parsed = JSON.parse(readFileSync(join(dir, name), "utf8")) as {
      files?: Record<string, number>
    }
    Object.assign(merged, parsed.files)
  }
  return merged
}

if (import.meta.main) {
  const suite = process.argv[2]
  if (suite !== "e2e" && suite !== "unit") {
    console.error("usage: test-legs.ts <e2e|unit> <timings dir>")
    process.exit(1)
  }
  const root = resolve(import.meta.dir, "../../..")
  const files = [...new Bun.Glob(GLOBS[suite]).scanSync({ cwd: root })]
    .filter((file) => suite === "e2e" || !file.endsWith(".e2e.test.ts"))
    .sort()
  const dir = process.argv[3] ?? ""
  const timings = dir ? readTimings(dir) : {}
  // WHY: LEGS forces the count so a run can measure a split the budget would not pick
  const forced = Number(process.env.LEGS)
  const legs = forced >= 1 ? Math.floor(forced) : legCount(timings, files, BUDGETS_MS[suite])
  console.log(JSON.stringify({ leg: Array.from({ length: legs }, (_, i) => i + 1), of: [legs] }))
}
