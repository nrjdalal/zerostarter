import { join, resolve } from "pathe"

// Regenerate packages/db/src/schema/auth.ts with the auth CLI, so the file is exactly what Better Auth's own generator emits for the declared plugins and columns, with its keys sorted by oxlint's perfectionist/sort-objects fix, and never carries a hand edit. The CLI runs under Node on purpose: under Bun, Function.prototype.toString drops the call in "() => new Date()", which is the text the generator tests before emitting a database default, so a Bun run silently loses every .defaultNow(). It runs inside packages/auth, where its config lives, because the CLI resolves the @/ alias from its working directory. --check regenerates to a scratch file and fails when the committed file differs.
const root = resolve(import.meta.dir, "../../..")
const authPackage = join(root, "packages/auth")
const config = join(authPackage, "auth-schema.config.ts")
const target = join(root, "packages/db/src/schema/auth.ts")
const check = process.argv.includes("--check")
const scratch = join(root, ".generated/sync-auth-schema.ts")

const capture = async (cmd: string[], cwd: string, stdin?: string): Promise<string> => {
  const proc = Bun.spawn(cmd, {
    cwd,
    stderr: "pipe",
    stdin: stdin === undefined ? "ignore" : new Blob([stdin]),
    stdout: "pipe",
  })
  const [out, err, status] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (status !== 0) throw new Error(`${cmd.join(" ")} failed (${status}):\n${err || out}`)
  return out
}

// An empty write first, so the finally can always delete the scratch whether or not the CLI got as far as writing it (-y lets the CLI overwrite it).
await Bun.write(scratch, "")
let generated: string
try {
  await capture(
    ["bunx", "auth", "generate", "--config", config, "--output", scratch, "-y"],
    authPackage,
  )
  let pass = 0
  while (Bun.spawnSync(["bunx", "oxlint", "--fix", scratch], { cwd: root }).exitCode)
    if (++pass === 5) throw new Error(`oxlint --fix left ${scratch} out of order after 5 passes`)
  generated = await capture(
    ["bun", "fmt", `--stdin-filepath=${target}`],
    authPackage,
    await Bun.file(scratch).text(),
  )
} finally {
  await Bun.file(scratch).delete()
}

// Compared with line endings normalized: a Windows checkout without a .gitattributes policy carries CRLF, and the formatter emits LF, which is drift in bytes and not in content.
const lf = (text: string) => text.replaceAll("\r\n", "\n")
const current = (await Bun.file(target).exists()) ? await Bun.file(target).text() : ""
if (check) {
  if (lf(generated) !== lf(current)) {
    console.error(
      "packages/db/src/schema/auth.ts is not what the generator emits; run: bun run sync:auth-schema",
    )
    process.exit(1)
  }
  console.log("auth schema is in sync")
} else {
  await Bun.write(target, generated)
  console.log(`wrote ${target}`)
}
