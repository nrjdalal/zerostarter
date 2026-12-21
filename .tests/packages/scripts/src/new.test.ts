import { afterAll, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { plan } from "../../../../packages/scripts/src/new"

const BARREL = 'export * from "@/routers/agents"\nexport * from "@/routers/waitlist"\n'
const INDEX = `import { agentsRouter, waitlistRouter } from "@/routers"

export const routes = app
  .basePath("/api")
  .route("/agents", agentsRouter)
  .route("/waitlist", waitlistRouter)
  .get("/docs", apiReference)
`
const ROUTE_FILES = {
  ".tests/tsconfig.json": "{}",
  "api/hono/src/index.ts": INDEX,
  "api/hono/src/routers/index.ts": BARREL,
}

const ROUTES = `import {
  RiBookLine,
  RiGroupLine,
} from "@remixicon/react"
import type { RemixiconComponentType } from "@remixicon/react"

export const routes: AppRoute[] = [
  {
    title: "Activity",
    nav: { group: "History", icon: RiHistoryLine },
    path: "/console/activity",
    role: "admin",
  },
  { title: "Console", path: "/console", role: "member" },
  { title: "Dashboard", path: "/dashboard", role: "user" },
]
`
const PAGE_FILES = { ...ROUTE_FILES, "web/next/src/lib/routes.ts": ROUTES }

const roots: string[] = []
afterAll(() => roots.forEach((root) => rmSync(root, { force: true, recursive: true })))

const fixture = async (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "new-"))
  roots.push(root)
  for (const [path, text] of Object.entries(files)) await Bun.write(join(root, path), text)
  return root
}

const planned = async (name: string, files: Record<string, string> = ROUTE_FILES) =>
  Object.fromEntries(
    (await plan("route", name, await fixture(files))).map(({ path, text }) => [path, text]),
  )

test("a route writes its router and its test, named from the kebab-case name", async () => {
  const writes = await planned("team-notes")
  expect(Object.keys(writes).sort()).toEqual([
    ".tests/api/hono/src/routers/team-notes.test.ts",
    "api/hono/src/index.ts",
    "api/hono/src/routers/index.ts",
    "api/hono/src/routers/team-notes.ts",
  ])
  expect(writes["api/hono/src/routers/team-notes.ts"]).toContain("export const teamNotesRouter =")
  expect(writes["api/hono/src/routers/team-notes.ts"]).toContain('tags: ["Team notes"]')
  expect(writes[".tests/api/hono/src/routers/team-notes.test.ts"]).toContain('"/api/team-notes"')
})

test("a route's export, import and mount each land A to Z among the existing ones", async () => {
  const middle = await planned("team-notes")
  expect(middle["api/hono/src/routers/index.ts"]).toBe(
    'export * from "@/routers/agents"\nexport * from "@/routers/team-notes"\nexport * from "@/routers/waitlist"\n',
  )
  expect(middle["api/hono/src/index.ts"]).toBe(
    INDEX.replace(
      "agentsRouter, waitlistRouter",
      "agentsRouter, teamNotesRouter, waitlistRouter",
    ).replace(
      '  .route("/waitlist"',
      '  .route("/team-notes", teamNotesRouter)\n  .route("/waitlist"',
    ),
  )
  const last = await planned("zoo")
  expect(last["api/hono/src/index.ts"]).toBe(
    INDEX.replace(
      "agentsRouter, waitlistRouter",
      "agentsRouter, waitlistRouter, zooRouter",
    ).replace(
      '  .route("/waitlist", waitlistRouter)',
      '  .route("/waitlist", waitlistRouter)\n  .route("/zoo", zooRouter)',
    ),
  )
})

test("a checkout with no .tests folder, as a fork has, gets no test file", async () => {
  const { ".tests/tsconfig.json": _, ...fork } = ROUTE_FILES
  expect(Object.keys(await planned("team-notes", fork))).not.toContain(
    ".tests/api/hono/src/routers/team-notes.test.ts",
  )
})

test.each([
  ["a name that is not kebab-case", "TeamNotes", ROUTE_FILES, "kebab-case"],
  [
    "a router file that already exists",
    "agents",
    { ...ROUTE_FILES, "api/hono/src/routers/agents.ts": "" },
    "api/hono/src/routers/agents.ts already exists",
  ],
  [
    "a mount chain with no .route line",
    "team-notes",
    { ...ROUTE_FILES, "api/hono/src/index.ts": 'import { agentsRouter } from "@/routers"\n' },
    "api/hono/src/index.ts has no match for",
  ],
  [
    "a name whose router is already wired",
    "v-1",
    {
      ...ROUTE_FILES,
      "api/hono/src/index.ts": INDEX.replace(
        "agentsRouter, waitlistRouter",
        "agentsRouter, v1Router, waitlistRouter",
      ),
    },
    "api/hono/src/index.ts already has v1Router",
  ],
])("%s refuses", async (_, name, files, message) => {
  await expect(planned(name, files)).rejects.toThrow(message)
})

test("a page writes its page file and lists itself in the route table just before Console", async () => {
  const writes = await plan("page", "team-notes", await fixture(PAGE_FILES))
  const byPath = Object.fromEntries(writes.map(({ path, text }) => [path, text]))
  expect(Object.keys(byPath).sort()).toEqual([
    "web/next/src/app/(console)/console/team-notes/page.tsx",
    "web/next/src/lib/routes.ts",
  ])
  const page = byPath["web/next/src/app/(console)/console/team-notes/page.tsx"]
  expect(page).toContain('title: "Team notes"')
  expect(page).toContain('canonical: "/console/team-notes"')
  expect(byPath["web/next/src/lib/routes.ts"]).toBe(
    ROUTES.replace("RiBookLine,\n  RiGroupLine", "RiBookLine,\n  RiFileLine, RiGroupLine").replace(
      '  { title: "Console"',
      '  {\n    title: "Team notes",\n    nav: { group: "Team notes", icon: RiFileLine },\n    path: "/console/team-notes",\n    role: "admin",\n  },\n  { title: "Console"',
    ),
  )
})

test("a second page imports the icon once and takes its entry", async () => {
  const routes = ROUTES.replace("RiBookLine,", "RiBookLine,\n  RiFileLine,")
  const writes = await plan(
    "page",
    "more-notes",
    await fixture({ ...PAGE_FILES, "web/next/src/lib/routes.ts": routes }),
  )
  const text = writes.find(({ path }) => path.endsWith("routes.ts"))?.text
  expect(text?.match(/RiFileLine,/g)).toHaveLength(1)
  expect(text).toContain('path: "/console/more-notes"')
})

test("an unknown template refuses", async () => {
  await expect(plan("widget", "team-notes", await fixture(ROUTE_FILES))).rejects.toThrow(
    "unknown template widget",
  )
})
