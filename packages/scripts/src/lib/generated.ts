export const lf = (text: string) => text.replaceAll("\r\n", "\n")

export const checkMode = () => process.argv.includes("--check")

type Target = { path: string; same?: (have: string, want: string) => boolean; want: string }

// WHY: writes each target that drifted from its wanted text, or with --check writes nothing and exits 1 naming each; line endings never count as drift.
export const syncFiles = async (
  targets: Target[],
  { fix, message }: { fix: string; message?: string },
): Promise<string[]> => {
  const drifted: Target[] = []
  for (const target of targets) {
    const file = Bun.file(target.path)
    const have = (await file.exists()) ? await file.text() : undefined
    const same = target.same ?? ((a, b) => lf(a) === lf(b))
    if (have === undefined || !same(have, target.want)) drifted.push(target)
  }
  if (checkMode()) {
    if (drifted.length) {
      console.error(message ?? `${drifted.map((t) => t.path).join(", ")} drifted; run: ${fix}`)
      process.exit(1)
    }
  } else for (const target of drifted) await Bun.write(target.path, target.want)
  return drifted.map((target) => target.path)
}
