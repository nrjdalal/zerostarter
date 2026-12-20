import { $ } from "bun"
import { join, resolve } from "pathe"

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

export const replaceRegion = (doc: string, open: string, close: string, body: string): string => {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const re = new RegExp(`(${escape(open)})[\\s\\S]*?(${escape(close)})`)
  if (!re.test(doc)) throw new Error(`missing the ${open} and ${close} markers`)
  return doc.replace(re, (_, start: string, end: string) => `${start}\n\n${body}\n\n${end}`)
}

// WHY: the temp file sits in the repo root so the repo's formatter config applies; bun fmt owns table alignment, so a render goes through it or the compact output drifts from what pre-commit formats.
export const formatText = async (text: string, ext: string): Promise<string> => {
  const tmp = join(
    resolve(import.meta.dir, "../../../.."),
    `.generated-${crypto.randomUUID()}.${ext}`,
  )
  try {
    await Bun.write(tmp, text)
    await $`bun fmt ${tmp}`.quiet()
    return await Bun.file(tmp).text()
  } finally {
    await $`rm -f ${tmp}`.quiet()
  }
}
