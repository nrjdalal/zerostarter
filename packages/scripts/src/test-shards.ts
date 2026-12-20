import { join, resolve } from "pathe"

// WHY: e2e shards pay about 100s of image build and start, so 90s of tests keeps a shard near 3 minutes
const BUDGET_MS = 90_000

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
  const dir = process.argv[2]
  if (!dir) {
    console.error("usage: test-shards.ts <timings dir>")
    process.exit(1)
  }
  const root = resolve(import.meta.dir, "../../..")
  const files = [...new Bun.Glob(".tests/**/*.e2e.test.ts").scanSync({ cwd: root })].sort()
  const timings: Record<string, number> = {}
  for (const name of new Bun.Glob("**/*.json").scanSync({ cwd: dir })) {
    const parsed = (await Bun.file(join(dir, name)).json()) as {
      files?: Record<string, number>
    }
    Object.assign(timings, parsed.files)
  }
  const shards = shardCount(timings, files, BUDGET_MS)
  console.log(
    JSON.stringify({ of: [shards], shard: Array.from({ length: shards }, (_, i) => i + 1) }),
  )
}
