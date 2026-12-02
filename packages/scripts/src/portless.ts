// Derives each app's public URLs from portless's PORTLESS_URL (worktree branch included) and injects them before spawning the real dev command; with PORTLESS_URL unset (PORTLESS=0, CI) it passes the command through, giving a labelled web app its own fixed port when none is set.

import { basename, resolve } from "node:path"

import { Glob } from "bun"

import { webApp } from "./web-app"

export const labelledWebs = (root = resolve(import.meta.dir, "../../..")): string[] =>
  [...new Glob("*/package.json").scanSync({ cwd: resolve(root, "web") })]
    .map((file) => file.split(/[\\/]/)[0])
    .filter((name) => name !== "next")
    .toSorted()

export const fixedPort = (app: string, webs: string[] = labelledWebs()): string | undefined =>
  webs.includes(app) ? String(3001 + webs.indexOf(app)) : undefined

export function deriveUrls(
  portlessUrl: string,
  webs: string[] = labelledWebs(),
): {
  api: string
  app: string
  web: string
  webs: string[]
} {
  const labels = new URL(portlessUrl).hostname.split(".")
  const appIdx = labels.length - 3
  const label = appIdx >= 0 ? labels[appIdx] : ""
  const hasApp = label === "api" || webs.includes(label)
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
    app: webs.includes(label) ? withApp(label) : web,
    web,
    webs: [web, ...webs.map(withApp)],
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
  const port = fixedPort(basename(webApp()))
  if (port && !process.env.PORT) overrides.PORT = port

  const proc = Bun.spawn(cmd, {
    env: { ...process.env, ...overrides },
    stdio: ["inherit", "inherit", "inherit"],
  })
  const stop = () => proc.kill()
  process.on("SIGINT", stop)
  process.on("SIGTERM", stop)
  process.exit((await proc.exited) ?? 1)
}
