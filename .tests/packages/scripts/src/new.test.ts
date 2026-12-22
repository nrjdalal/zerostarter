import { expect, test } from "bun:test"

import { join } from "pathe"

import { plan } from "../../../../packages/scripts/src/new"
import { tmpDir } from "../../../tmp"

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

const fixture = async (files: Record<string, string>) => {
  const root = tmpDir("new")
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
    "a mount chain with no .route line, in a checkout with no .tests folder",
    "team-notes",
    {
      "api/hono/src/index.ts": 'import { agentsRouter } from "@/routers"\n',
      "api/hono/src/routers/index.ts": BARREL,
    },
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
  expect(page).toContain("<PageShell>\n")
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

const PACKAGE_FILES = {
  ...ROUTE_FILES,
  ".agents/skills/codebase-map/SKILL.md": "packages/auth/ # a\npackages/db/ # b\n",
  "AGENTS.md": "shared `packages/*` (auth, db, env), with build-only tooling in `x`\n",
  "packages/config/src/site.ts": "- \\`packages/auth/\\` - a\n- \\`packages/db/\\` - b\n",
  "packages/scripts/src/build-sizes.ts": '  "@packages/auth": 1,\n  "@packages/db": 2,\n',
  "README.md": "    ├── auth/ # a\n    ├── db/ # b\n    └── cli/ # c\n",
  "web/next/content/docs/getting-started/project-structure.mdx":
    "│  ├─ auth/ # a\n│  ├─ db/ # b\n│  └─ tooling/ # c\n\n| Package | Holds |\n| `auth` | a |\n| `db` | b |\n",
}

test("a package writes its manifest, build config, source and test, and lists itself in each mirror", async () => {
  const writes = await plan("package", "team-notes", await fixture(PACKAGE_FILES))
  const byPath = Object.fromEntries(writes.map(({ path, text }) => [path, text]))
  expect(Object.keys(byPath).sort()).toEqual([
    ".agents/skills/codebase-map/SKILL.md",
    ".tests/packages/team-notes/src/index.test.ts",
    "AGENTS.md",
    "README.md",
    "packages/config/src/site.ts",
    "packages/scripts/src/build-sizes.ts",
    "packages/team-notes/package.json",
    "packages/team-notes/src/index.ts",
    "packages/team-notes/tsdown.config.ts",
    "web/next/content/docs/getting-started/project-structure.mdx",
  ])
  expect(JSON.parse(byPath["packages/team-notes/package.json"] ?? "")).toMatchObject({
    name: "@packages/team-notes",
  })
  expect(byPath["packages/team-notes/src/index.ts"]).toContain("export const teamNotes =")
  expect(byPath["AGENTS.md"]).toContain("(auth, db, env, team-notes), with")
  expect(byPath["README.md"]).toBe(
    "    ├── auth/ # a\n    ├── db/ # b\n    ├── team-notes/ # A package to fill in\n    └── cli/ # c\n",
  )
  expect(byPath["packages/scripts/src/build-sizes.ts"]).toContain('"@packages/team-notes": await')
  expect(byPath["packages/config/src/site.ts"]).toContain("\\`packages/team-notes/\\` - ")
  const docs = byPath["web/next/content/docs/getting-started/project-structure.mdx"]
  expect(docs).toContain("│  ├─ team-notes/ # a package to fill in\n│  └─ tooling/")
  expect(docs).toContain("| `team-notes` | A package to fill in |")
  expect(byPath[".agents/skills/codebase-map/SKILL.md"]).toContain("packages/team-notes/ #")
})

test("a package in a fork lists itself where the fork has a list, and skips the rest", async () => {
  const { "web/next/content/docs/getting-started/project-structure.mdx": _docs, ...rest } =
    PACKAGE_FILES
  const fork = { ...rest, "README.md": "# a fork\n" }
  const writes = await plan("package", "team-notes", await fixture(fork))
  expect(writes.map(({ path }) => path).sort()).toEqual([
    ".agents/skills/codebase-map/SKILL.md",
    ".tests/packages/team-notes/src/index.test.ts",
    "AGENTS.md",
    "packages/config/src/site.ts",
    "packages/scripts/src/build-sizes.ts",
    "packages/team-notes/package.json",
    "packages/team-notes/src/index.ts",
    "packages/team-notes/tsdown.config.ts",
  ])
})

test("an unknown template refuses", async () => {
  await expect(plan("widget", "team-notes", await fixture(ROUTE_FILES))).rejects.toThrow(
    "unknown template widget",
  )
})
