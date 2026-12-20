import { join, resolve } from "pathe"

// WHY: an e2e shard pays about 100s of image build and start, so 90s of tests keeps it near 3 minutes
// WHY: a unit shard pays about 40s of install and package build, so 120s of tests keeps it near 3 minutes
const SUITES = {
  e2e: { budgetMs: 90_000, glob: ".tests/**/*.e2e.test.ts" },
  unit: { budgetMs: 120_000, glob: ".tests/**/*.test.{ts,tsx}" },
}

export const shardCount = (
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

if (import.meta.main) {
  const suite = SUITES[process.argv[2] as keyof typeof SUITES]
  const dir = process.argv[3]
  if (!suite || !dir) {
    console.error("usage: test-shards.ts <e2e|unit> <timings dir>")
    process.exit(1)
  }
  const root = resolve(import.meta.dir, "../../..")
  const files = [...new Bun.Glob(suite.glob).scanSync({ cwd: root })]
  const timings: Record<string, number> = {}
  for (const name of new Bun.Glob("**/*.json").scanSync({ cwd: dir })) {
    const parsed = (await Bun.file(join(dir, name)).json()) as {
      files?: Record<string, number>
    }
    Object.assign(timings, parsed.files)
  }
  const shards = shardCount(timings, files, suite.budgetMs)
  console.log(
    JSON.stringify({ of: [shards], shard: Array.from({ length: shards }, (_, i) => i + 1) }),
  )
}
