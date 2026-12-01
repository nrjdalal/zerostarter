// Derives each app's public URLs from portless's PORTLESS_URL (worktree branch included) and injects them before spawning the real dev command; a transparent pass-through when PORTLESS_URL is unset (PORTLESS=0, CI).

const LABELLED_WEBS = ["start"]

export function deriveUrls(portlessUrl: string): {
  api: string
  app: string
  web: string
  webs: string[]
} {
  const labels = new URL(portlessUrl).hostname.split(".")
  const appIdx = labels.length - 3
  const label = appIdx >= 0 ? labels[appIdx] : ""
  const hasApp = label === "api" || LABELLED_WEBS.includes(label)
  const webLabels = hasApp ? labels.toSpliced(appIdx, 1) : labels
  const toOrigin = (host: string[]) => {
    const url = new URL(portlessUrl)
    url.hostname = host.join(".")
    return url.origin
  }
  const withApp = (app: string) => toOrigin(webLabels.toSpliced(webLabels.length - 2, 0, app))
  const web = toOrigin(webLabels)
  return {
    api: withApp("api"),
    app: LABELLED_WEBS.includes(label) ? withApp(label) : web,
    web,
    webs: [web, ...LABELLED_WEBS.map(withApp)],
  }
}

if (import.meta.main) {
  const cmd = process.argv.slice(2)
  if (cmd.length === 0) {
    console.error("portless: no command given")
    process.exit(1)
  }

  const overrides: Record<string, string> = {}
  const portlessUrl = process.env.PORTLESS_URL
  if (portlessUrl) {
    const { api, app, webs } = deriveUrls(portlessUrl)
    overrides.NEXT_PUBLIC_APP_URL = app
    overrides.NEXT_PUBLIC_API_URL = api
    overrides.HONO_APP_URL = api
    overrides.HONO_TRUSTED_ORIGINS = webs.join(",")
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
