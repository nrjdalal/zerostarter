import { afterEach, beforeEach, expect, spyOn, test } from "bun:test"
import type { Mock } from "bun:test"

import { join } from "pathe"

import { plan } from "../../../../packages/scripts/src/new"
import { fromRoot } from "../../../root"
import { tmpDir } from "../../../tmp"

// WHY: plan prints a line for each test it leaves out, which reads as a fault in a passing run
let log: Mock<typeof console.log>
beforeEach(() => {
  log = spyOn(console, "log").mockImplementation(() => {})
})
afterEach(() => log.mockRestore())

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

test("a project that deleted its .tests folder gets no test file", async () => {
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

const TABLE_FILES = {
  ...PAGE_FILES,
  ".tests/stack.ts": "",
  "api/hono/src/routers/index.ts":
    'export * from "@/routers/admin"\nexport * from "@/routers/agents"\nexport * from "@/routers/waitlist"\n',
  "api/hono/src/routers/v1.ts": `import { adminRouter } from "@/routers/admin"

export const v1Router = new Hono()
  .use("/*", authMiddleware)
  .route("/admin", adminRouter)
`,
  "packages/config/src/console.ts": `export const ACTIVITY_ACTIONS = [
  "allowlist.add",
  "waitlist.remove",
] as const
`,
  "packages/db/src/console.ts": `export const roleChangeSummary = (email: string) => {
  return \`Set \${email}\`
}

export const banSummary = (email: string) => \`Banned \${email}\`

export const waitlistRemoveSummary = (email: string) => \`Removed \${email} from the waitlist\`

export type ActivityEvent = { summary: string }
`,
  "packages/db/src/schema/index.ts": `import { boolean, char, date, inet, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, uuid, varchar } from "${fromRoot("packages/db/node_modules/drizzle-orm/pg-core/index.js")}"

export const keyless = pgTable("keyless", { title: text("title") })

export const required = pgTable("required", {
  id: text("id").primaryKey(),
  code: char("code", { length: 1 }).notNull(),
  day: date("day").notNull(),
  host: inet("host").notNull(),
  meta: jsonb("meta").notNull(),
  mood: pgEnum("mood", ["calm", "loud"])("mood").notNull(),
  price: numeric("price").notNull(),
  ref: uuid("ref").notNull(),
  tags: text("tags").array().notNull(),
})

export const teamNote = pgTable("team_note", {
  id: text("id").primaryKey(),
  title: varchar("title", { length: 80 }).notNull(),
  accessToken: text("access_token"),
  archived: boolean("archived"),
  hash: text("hash"),
  idToken: text("id_token"),
  key: text("key").notNull(),
  meta: jsonb("meta"),
  password: text("password"),
  pinned: boolean("pinned").notNull(),
  refreshToken: text("refresh_token"),
  secret: text("secret"),
  token: text("token"),
  views: integer("views").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  readAt: timestamp("read_at"),
})

export const undated = pgTable("undated", { id: text("id").primaryKey() })
`,
  "web/next/src/lib/activity.ts": `export const ACTION_LABELS: Record<ActivityAction, string> = {
  "allowlist.add": "Added rule",
  "waitlist.remove": "Removed signup",
}
`,
}

const planTable = async (name: string, files: Record<string, string> = TABLE_FILES) => {
  const writes = await plan("data-table", name, await fixture(files))
  return {
    printed: log.mock.calls.map(([line]) => line),
    writes: Object.fromEntries(writes.map(({ path, text }) => [path, text])),
  }
}

const TABLE_ROUTER = "api/hono/src/routers/admin-team-note.ts"
const TABLE_COLUMNS = "web/next/src/app/(console)/console/team-note/components/data-columns.tsx"

test("a data table writes its router, page, columns, table and end-to-end test", async () => {
  const { writes } = await planTable("team-note")
  expect(Object.keys(writes).sort()).toEqual([
    ".tests/api/hono/src/routers/admin-team-note.e2e.test.ts",
    TABLE_ROUTER,
    "api/hono/src/routers/index.ts",
    "api/hono/src/routers/v1.ts",
    "packages/config/src/console.ts",
    "packages/db/src/console.ts",
    TABLE_COLUMNS,
    "web/next/src/app/(console)/console/team-note/components/data-table.tsx",
    "web/next/src/app/(console)/console/team-note/page.tsx",
    "web/next/src/lib/activity.ts",
    "web/next/src/lib/routes.ts",
  ])
  expect(writes["web/next/src/app/(console)/console/team-note/page.tsx"]).toContain(
    '<PageShell className="flex h-svh flex-col">\n',
  )
})

test("a project whose .tests folder has no stack.ts gets no end-to-end test, and a line that says so", async () => {
  const { ".tests/stack.ts": _, ...files } = TABLE_FILES
  const { printed, writes } = await planTable("team-note", files)
  const path = ".tests/api/hono/src/routers/admin-team-note.e2e.test.ts"
  expect(Object.keys(writes)).not.toContain(path)
  expect(printed).toContain(`skipped ${path}: this project has no .tests/stack.ts`)
})

test.each([
  ["text", 'id: z.string().meta({ example: "text" }),', 'textColumn("id", "Id"),'],
  ["varchar", 'title: z.string().meta({ example: "text" }),', 'textColumn("title", "Title"),'],
  [
    "boolean",
    "pinned: z.boolean().meta({ example: true }),",
    'textColumn("pinned", "Pinned", { value: (row) => (row.pinned ? "Yes" : "No") }),',
  ],
  [
    "nullable boolean",
    "archived: z.boolean().nullable().meta({ example: true }),",
    'textColumn("archived", "Archived", { value: (row) => (row.archived === null ? "-" : row.archived ? "Yes" : "No") }),',
  ],
  ["integer", "views: z.number().meta({ example: 1 }),", 'textColumn("views", "Views"),'],
  [
    "timestamp",
    'createdAt: isoTimestamp("2026-01-21T13:06:25.712Z"),',
    'textColumn("createdAt", "Created at", { value: (row) => relativeTime(row.createdAt, new Date()) }),',
  ],
  [
    "nullable timestamp",
    'readAt: isoTimestamp("2026-01-21T13:06:25.712Z").nullable(),',
    'textColumn("readAt", "Read at", { value: (row) => (row.readAt ? relativeTime(row.readAt, new Date()) : "-") }),',
  ],
])("a %s column maps to its schema field and its table column", async (_, field, column) => {
  const { writes } = await planTable("team-note")
  expect(writes[TABLE_ROUTER]).toContain(field)
  expect(writes[TABLE_COLUMNS]).toContain(column)
})

test("search covers the text columns alone, and the default sort is createdAt, else id", async () => {
  const { writes } = await planTable("team-note")
  expect(writes[TABLE_ROUTER]).toContain("search(q, teamNote.id, teamNote.title)")
  expect(writes[TABLE_ROUTER]).toContain('.default("createdAt")')
  const undated = await planTable("undated")
  expect(undated.writes["api/hono/src/routers/admin-undated.ts"]).toContain('.default("id")')
})

test("a secret or a type with no mapping reaches no app file and is printed as skipped", async () => {
  const { printed, writes } = await planTable("team-note")
  const secrets = ["accessToken", "hash", "idToken", "key", "password", "refreshToken", "secret"]
  for (const key of [...secrets, "meta", "token"]) {
    expect(writes[TABLE_ROUTER]).not.toContain(`teamNote.${key},`)
    expect(writes[TABLE_COLUMNS]).not.toContain(`"${key}"`)
  }
  expect(printed).toEqual([
    "shown: id, title, archived, pinned, views, createdAt, readAt",
    "skipped accessToken: a secret by its name",
    "skipped hash: a secret by its name",
    "skipped idToken: a secret by its name",
    "skipped key: a secret by its name",
    "skipped meta: no mapping for PgJsonb",
    "skipped password: a secret by its name",
    "skipped refreshToken: a secret by its name",
    "skipped secret: a secret by its name",
    "skipped token: a secret by its name",
  ])
})

test("the end-to-end test's row takes a value for each required column, and a type with none is named", async () => {
  const { printed, writes } = await planTable("required")
  expect(writes[".tests/api/hono/src/routers/admin-required.e2e.test.ts"]).toContain(
    `("id", "code", "day", "meta", "mood", "price", "ref", "tags") values (\${ROW_ID}, '0', 'now', '0', 'calm', '0', gen_random_uuid(), '{}')`,
  )
  expect(printed).toContain("host needs a value in the end-to-end test: no seed for PgInet")
})

test.each([
  ["a table the schema does not export", "team-task", "exports no table teamTask"],
  ["a table with no id column", "keyless", "keyless has no text id column"],
])("%s refuses", async (_, name, message) => {
  await expect(planTable(name)).rejects.toThrow(message)
})

test("a data table's edits each land A to Z, and its route entry just before Console", async () => {
  const { writes } = await planTable("team-note")
  const added = (path: keyof typeof TABLE_FILES, before: string, item: string) =>
    expect(writes[path]).toBe(TABLE_FILES[path].replace(before, () => item + before))
  added(
    "api/hono/src/routers/index.ts",
    'export * from "@/routers/agents"',
    'export * from "@/routers/admin-team-note"\n',
  )
  added("packages/config/src/console.ts", '  "waitlist.remove"', '  "team-note.remove",\n')
  added(
    "packages/db/src/console.ts",
    "export const waitlistRemoveSummary",
    "export const teamNoteRemoveSummary = (id: string) => `Removed team note ${id}`\n\n",
  )
  added(
    "web/next/src/lib/activity.ts",
    '  "waitlist.remove"',
    '  "team-note.remove": "Removed team note",\n',
  )
  expect(writes["api/hono/src/routers/v1.ts"]).toBe(
    TABLE_FILES["api/hono/src/routers/v1.ts"]
      .replace(
        'from "@/routers/admin"\n',
        'from "@/routers/admin"\nimport { adminTeamNoteRouter } from "@/routers/admin-team-note"\n',
      )
      .replace(
        '.route("/admin", adminRouter)\n',
        '.route("/admin", adminRouter)\n  .route("/admin/team-note", adminTeamNoteRouter)\n',
      ),
  )
  expect(writes["web/next/src/lib/routes.ts"]).toBe(
    ROUTES.replace("RiGroupLine,", "RiGroupLine, RiTableLine,").replace(
      '  { title: "Console"',
      '  {\n    title: "Team note",\n    nav: { group: "Team note", icon: RiTableLine },\n    path: "/console/team-note",\n    role: "admin",\n  },\n  { title: "Console"',
    ),
  )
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

test("a file the formatter refuses prints its error and the files already written, and exits 1", async () => {
  const root = await fixture({ ...ROUTE_FILES, "api/hono/src/index.ts": `${INDEX}const = 1\n` })
  const { exitCode, stderr } = Bun.spawnSync(
    [process.execPath, fromRoot("packages/scripts/src/new.ts"), "route", "team-notes"],
    { cwd: root },
  )
  const printed = stderr.toString()
  expect(exitCode).toBe(1)
  expect(printed).toContain("index.ts:9:7")
  expect(printed).toContain("\napi/hono/src/routers/team-notes.ts\n")
  expect(await Bun.file(join(root, "api/hono/src/routers/team-notes.ts")).exists()).toBe(true)
})
