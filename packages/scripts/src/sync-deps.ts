import { join } from "pathe"

import pins from "./pins.json"

// The mechanical part of a dependency refresh: update the npm tree, install again, then name each copy of outside code that has a newer version.
// "Latest" is the newest stable version at least 1 day old, the same gate as bunfig's minimumReleaseAge, so it never asks for a re-copy the install gate would refuse.

export type Pin = {
  file: string
  id: string
  marker: string
  package: string
  recopy: string
  starterOnly?: boolean
  version: string
}

export type Packument = { time: Record<string, string> }

export type Result =
  | { id: string; kind: "current"; pin: Pin }
  | { id: string; kind: "drift"; pin: Pin }
  | { id: string; kind: "skipped"; pin: Pin }
  | { id: string; kind: "stale"; latest: string; pin: Pin }
  | { error: string; id: string; kind: "unchecked"; pin: Pin }

type Options = {
  fetchPackument?: (name: string) => Promise<Packument>
  now?: number
  root?: string
}

type Sync = Options & {
  exec?: (command: string[]) => Promise<number>
  list?: Pin[]
  log?: (line: string) => void
}

export const MIN_AGE_MS = 86_400_000

const STABLE = /^\d+\.\d+\.\d+$/

export const latestEligible = (doc: Packument, now: number): string | undefined => {
  let latest: string | undefined
  for (const [version, published] of Object.entries(doc.time)) {
    if (!STABLE.test(version) || !(now - Date.parse(published) >= MIN_AGE_MS)) continue
    if (latest === undefined || Bun.semver.order(version, latest) === 1) latest = version
  }
  return latest
}

const fromRegistry = async (name: string): Promise<Packument> => {
  const response = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2F")}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as Packument
}

export const checkPins = async (
  list: Pin[],
  { fetchPackument = fromRegistry, now = Date.now(), root = process.cwd() }: Options = {},
): Promise<Result[]> =>
  Promise.all(
    list.map(async (pin): Promise<Result> => {
      const text = await Bun.file(join(root, pin.file))
        .text()
        .catch(() => null)
      if (text === null && pin.starterOnly) return { id: pin.id, kind: "skipped", pin }
      if (text === null || !text.includes(pin.marker)) return { id: pin.id, kind: "drift", pin }
      try {
        const latest = latestEligible(await fetchPackument(pin.package), now)
        if (latest !== undefined && Bun.semver.order(latest, pin.version) === 1) {
          return { id: pin.id, kind: "stale", latest, pin }
        }
        return { id: pin.id, kind: "current", pin }
      } catch (error) {
        return { id: pin.id, error: (error as Error).message, kind: "unchecked", pin }
      }
    }),
  )

export const report = (results: Result[]): string[] =>
  results.map((result) => {
    const { pin } = result
    switch (result.kind) {
      case "current":
        return `current ${pin.id}: ${pin.package} ${pin.version}`
      case "drift":
        return `drift ${pin.id}: ${pin.file} no longer holds "${pin.marker}"; update pins.json with the file`
      case "skipped":
        return `skipped ${pin.id}: ${pin.file} is not in this tree (a file the starter keeps and forks do not take)`
      case "stale":
        return `stale ${pin.id}: ${pin.package} pinned ${pin.version}, latest ${result.latest}: ${pin.recopy}`
      case "unchecked":
        return `could not check ${pin.id}: ${result.error}`
    }
  })

const inherit = (command: string[]) =>
  Bun.spawn(command, { stderr: "inherit", stdin: "inherit", stdout: "inherit" }).exited

const UPDATE = [
  // KEEP ORDER: one command's argv, in the order bun reads it
  ["bun", "update", "-r", "--latest"],
  ["bun", "install"],
]

export const syncDeps = async ({
  exec = inherit,
  list = pins,
  log = console.log,
  ...options
}: Sync = {}): Promise<number> => {
  for (const command of UPDATE) {
    const code = await exec(command)
    if (code !== 0) {
      log(`${command.join(" ")} exited ${code}, so the pins were not checked`)
      return code
    }
  }
  const results = await checkPins(list, options)
  for (const line of report(results)) log(line)
  const outdated = await exec(["bun", "outdated", "-r"])
  const kinds = new Set(results.map((result) => result.kind))
  if (kinds.has("stale") || kinds.has("drift")) return 1
  return kinds.has("unchecked") || outdated !== 0 ? 2 : 0
}

if (import.meta.main) process.exit(await syncDeps())
