import { join } from "pathe"

// Derives each app's public URLs from portless's PORTLESS_URL (worktree branch included) and injects them before spawning the real dev command; a transparent pass-through when PORTLESS_URL is unset (PORTLESS=0, CI). Each host is its app's declared portless.name, so the worktree prefix is whatever comes before the running app's own name.

type Names = { api: string; web: string }

export const deriveUrls = (portlessUrl: string, own: string, names: Names): Names => {
  const host = new URL(portlessUrl).hostname
  const at = host.lastIndexOf(`${own}.`)
  if (at < 0 || (at > 0 && host[at - 1] !== "."))
    throw new Error(`portless: ${host} does not carry this app's portless.name, ${own}`)
  const prefix = host.slice(0, at)
  const suffix = host.slice(at + own.length)
  const toOrigin = (name: string) => {
    const url = new URL(portlessUrl)
    url.hostname = `${prefix}${name}${suffix}`
    return url.origin
  }
  return { api: toOrigin(names.api), web: toOrigin(names.web) }
}

const portlessName = async (path: string): Promise<string> =>
  ((await Bun.file(path).json()) as { portless: { name: string } }).portless.name

if (import.meta.main) {
  const cmd = process.argv.slice(2)
  if (cmd.length === 0) {
    console.error("portless: no command given")
    process.exit(1)
  }

  const overrides: Record<string, string> = {}
  const portlessUrl = process.env.PORTLESS_URL
  if (portlessUrl) {
    const root = join(import.meta.dir, "../../..")
    const { web, api } = deriveUrls(portlessUrl, await portlessName("package.json"), {
      api: await portlessName(join(root, "api/hono/package.json")),
      web: await portlessName(join(root, "web/next/package.json")),
    })
    overrides.NEXT_PUBLIC_APP_URL = web
    overrides.NEXT_PUBLIC_API_URL = api
    overrides.HONO_APP_URL = api
    overrides.HONO_TRUSTED_ORIGINS = web
  }

  const proc = Bun.spawn(cmd, {
    env: { ...process.env, ...overrides },
    stdio: ["inherit", "inherit", "inherit"],
  })
  const stop = () => proc.kill()
  process.on("SIGINT", stop)
  process.on("SIGTERM", stop)
  process.exit((await proc.exited) ?? 1)
}
