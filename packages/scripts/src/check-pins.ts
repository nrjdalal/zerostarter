import { join } from "node:path"

import pins from "./pins.json"

// Names every pin whose upstream has a newer version, for code this repo copied from an outside package; `pins.json` is the one list of those pins, and `bun run check:pins` runs it read-only against the npm registry.
// "Latest" is the newest stable version at least 3 days old, the same gate as bunfig's minimumReleaseAge, so it never asks for a re-copy the install gate would refuse.

export type Pin = {
  file: string
  id: string
  marker: string
  package: string
  recopy: string
  version: string
}

export type Packument = { time: Record<string, string> }

export type Result =
  | { id: string; kind: "current"; pin: Pin }
  | { id: string; kind: "drift"; pin: Pin }
  | { id: string; kind: "stale"; latest: string; pin: Pin }
  | { error: string; id: string; kind: "unchecked"; pin: Pin }

type Options = {
  fetchPackument?: (name: string) => Promise<Packument>
  now?: number
  root?: string
}

const MIN_AGE_MS = 3 * 86_400_000

const STABLE = /^\d+\.\d+\.\d+$/

export const latestEligible = (doc: Packument, now: number): string | undefined => {
  let latest: string | undefined
  for (const [version, published] of Object.entries(doc.time)) {
    if (!STABLE.test(version) || now - Date.parse(published) < MIN_AGE_MS) continue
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
      const text = await Bun.file(join(root, pin.file)).text()
      if (!text.includes(pin.marker)) return { id: pin.id, kind: "drift", pin }
      try {
        const latest = latestEligible(await fetchPackument(pin.package), now)
        if (latest !== undefined && Bun.semver.order(latest, pin.version) === 1) {
          return { id: pin.id, kind: "stale", latest, pin }
        }
        return { id: pin.id, kind: "current", pin }
      } catch (error) {
        return { error: (error as Error).message, id: pin.id, kind: "unchecked", pin }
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
      case "stale":
        return `stale ${pin.id}: ${pin.package} pinned ${pin.version}, latest ${result.latest}: ${pin.recopy}`
      case "unchecked":
        return `could not check ${pin.id}: ${result.error}`
    }
  })

if (import.meta.main) {
  const results = await checkPins(pins)
  for (const line of report(results)) console.log(line)
  const kinds = new Set(results.map((result) => result.kind))
  process.exit(kinds.has("stale") || kinds.has("drift") ? 1 : kinds.has("unchecked") ? 2 : 0)
}
