import { expect, test } from "bun:test"
import { chmodSync, existsSync, readFileSync, rmSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { join } from "pathe"

import { convertRepo } from "../../../../../packages/cli/src/convert"
import { git } from "../../../../git"
import { fromRoot } from "../../../../root"
import { tmpDir } from "../../../../tmp"

// WHY: this test installs and type checks a whole project, so it has a file of its own and runs beside sync.test.ts
test("the owner's changes and deletions stay, each is named, and the project type checks", async () => {
  const INDEX = "api/hono/src/index.ts"
  const LINK = ".github/skills"
  const NAVBAR = "web/next/src/components/common/navbar.tsx"
  const NOTICE = ".github/licenses/zerostarter.md"
  const PAGING = "api/hono/src/lib/paging.ts"
  const REVIVED = ".github/workflows/auto-canary-into-main.yml"
  const ROUTERS = "api/hono/src/routers/index.ts"
  const SECRET = "mine/secret.txt"
  const SETTINGS = ".vscode/settings.json"
  const SITE = "packages/config/src/site.ts"
  const TABLE = "packages/db/src/schema/invoice.ts"
  const WORKFLOW = ".github/workflows/auto-labeler.yml"
  const starter = tmpDir("sync-starter")
  git(starter, "init", "-q", "-b", "main")
  // WHY: sharing the repo's objects gives the starter this commit's files without its history, which CI's checkout lacks
  const objects = git(fromRoot(), "rev-parse", "--path-format=absolute", "--git-path", "objects")
  await Bun.write(join(starter, ".git/objects/info/alternates"), `${objects}\n`)
  git(starter, "read-tree", git(fromRoot(), "rev-parse", "HEAD^{tree}"))
  git(starter, "checkout-index", "-a")
  await Bun.write(
    join(starter, "packages/extra/package.json"),
    '{ "name": "@packages/extra", "private": true }\n',
  )
  const honoPkg = readFileSync(join(starter, "api/hono/package.json"), "utf8")
  await Bun.write(
    join(starter, "api/hono/package.json"),
    honoPkg.replace('"dependencies": {', '"dependencies": { "@packages/extra": "workspace:*",'),
  )
  git(starter, "add", "-A")
  git(starter, "commit", "-q", "-m", "first")
  const latest = [INDEX, NAVBAR, NOTICE, PAGING, REVIVED].map(
    (path) => [path, readFileSync(join(starter, path), "utf8")] as const,
  )
  for (const [path, content] of latest) await Bun.write(join(starter, path), `${content}// old\n`)
  for (const path of [NOTICE, REVIVED]) rmSync(join(starter, path))
  git(starter, "add", "-A")
  git(starter, "commit", "-q", "-m", "old")

  const project = join(tmpDir("sync-project"), "acme")
  git(starter, "clone", "-q", starter, project)
  convertRepo(project, { name: "acme" })
  git(project, "add", "-A")
  git(project, "commit", "-q", "-m", "ci(init): re-baseline as acme")

  const index = readFileSync(join(project, INDEX), "utf8")
    .replace("agentsRouter, ", "agentsRouter, ticketsRouter, ")
    .replace('  .route("/v1"', '  .route("/tickets", ticketsRouter)\n  .route("/v1"')
  const own = {
    ".gitignore": readFileSync(join(project, ".gitignore"), "utf8").replace(
      ".zerostarter/\n",
      `mine/\n${SETTINGS}\n`,
    ),
    ".tests/git.ts": "export const mine = true\n",
    "api/hono/src/routers/tickets.ts":
      'import { Hono } from "hono"\n\nexport const ticketsRouter = new Hono().get("/", (c) => c.json({ data: [] }))\n',
    "api/hono/src/tickets-client.ts":
      'import { hc } from "hono/client"\n\nimport type { AppType } from "@/index"\n\nexport const listTickets = () => hc<AppType>("").api.tickets.$get()\n',
    [INDEX]: index,
    "packages/db/src/schema/ticket.ts": "export const ticket = 1\n",
    "packages/mine/package.json": '{"version":"0.0.0","private":true,"name":"@packages/mine"}',
    [ROUTERS]: `${readFileSync(join(project, ROUTERS), "utf8")}export * from "@/routers/tickets"\n`,
    [SETTINGS]: '{ "mine": true }\n',
    [SITE]: `${readFileSync(join(project, SITE), "utf8")}export   const mine = 1\n`,
  }
  for (const [path, content] of Object.entries(own)) await Bun.write(join(project, path), content)
  for (const path of [LINK, WORKFLOW, "packages/extra/package.json"]) {
    rmSync(join(project, path), { recursive: true })
  }
  const ownHonoPkg = readFileSync(join(project, "api/hono/package.json"), "utf8")
  await Bun.write(
    join(project, "api/hono/package.json"),
    ownHonoPkg.replace(/\s*"@packages\/extra": "workspace:\*",/, ""),
  )
  git(project, "rm", "-q", "--cached", SETTINGS)
  await Bun.write(join(project, SECRET), "a local secret\n")
  const secrets = [SECRET, SETTINGS].map((path) => git(project, "hash-object", path))
  // WHY: a file nobody can read, as the data folder of a container holds, fails any git add that reaches it
  chmodSync(join(project, SECRET), 0)
  git(project, "add", "-A")
  git(project, "commit", "-q", "-m", "feat: tickets")

  for (const [path, content] of latest) await Bun.write(join(starter, path), content)
  await Bun.write(join(starter, INDEX), `${readFileSync(join(starter, INDEX), "utf8")}// new\n`)
  for (const path of [WORKFLOW, ".gitignore", ".tests/git.ts"]) {
    await Bun.write(join(starter, path), `${readFileSync(join(starter, path), "utf8")}# new\n`)
  }
  await Bun.write(
    join(starter, ".gitpickignore"),
    readFileSync(join(starter, ".gitpickignore"), "utf8").replace("\n.tests/\n", "\n"),
  )
  const starterPkg = readFileSync(join(starter, "package.json"), "utf8")
  await Bun.write(
    join(starter, "package.json"),
    starterPkg.replace('"scripts": {', '"scripts": { "a-new-script": "true",'),
  )
  await Bun.write(join(starter, "packages/extra/new.ts"), "export const isNew = true\n")
  await Bun.write(join(starter, TABLE), "export const invoice = 1\n")
  await Bun.write(
    join(starter, "packages/fresh/package.json"),
    '{ "name": "@packages/fresh", "private": true }\n',
  )
  await Bun.write(
    join(starter, "api/hono/package.json"),
    readFileSync(join(starter, "api/hono/package.json"), "utf8").replace(
      '"dependencies": {',
      '"dependencies": { "@packages/fresh": "workspace:*",',
    ),
  )
  git(starter, "add", "-A")
  git(starter, "commit", "-q", "-m", "new")

  const synced = Bun.spawnSync(
    [process.execPath, fromRoot("packages/cli/bin/index.ts"), "sync", project],
    {
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: `url.${starter}.insteadOf`,
        GIT_CONFIG_VALUE_0: "https://github.com/nrjdalal/zerostarter.git",
      },
    },
  )
  expect({ exitCode: synced.exitCode, stderr: synced.stderr.toString() }).toMatchObject({
    exitCode: 0,
  })
  const out = stripVTControlCharacters(synced.stdout.toString())

  for (const [path, content] of Object.entries(own))
    expect(readFileSync(join(project, path), "utf8")).toBe(content)
  for (const path of [LINK, WORKFLOW, "packages/extra/new.ts", "packages/extra/package.json"]) {
    expect(existsSync(join(project, path))).toBe(false)
  }
  for (const path of [NOTICE, PAGING, REVIVED, ".tests/tmp.ts"]) {
    expect(readFileSync(join(project, path), "utf8")).toBe(
      readFileSync(join(starter, path), "utf8"),
    )
  }
  expect(readFileSync(join(project, NAVBAR), "utf8")).not.toContain("// old")
  const tables = readFileSync(join(project, "packages/db/src/schema/index.ts"), "utf8")
  expect(tables).toContain('export * from "@/schema/invoice"\nexport * from "@/schema/ticket"\n')
  expect(out).toContain(
    `Added new tables. Run bun run db:generate, then bun run db:migrate:\n  │  ${TABLE}\n`,
  )

  const report = out.slice(out.indexOf("Kept the files")).replaceAll(project, "<project>")
  expect(report.replace(/\b[0-9a-f]{40}\b/g, "<blob>"))
    .toBe(`Kept the files you changed or deleted. The starter has nothing new for these:
  │  .github/skills
  │  api/hono/src/routers/index.ts
  │  packages/extra/package.json
  ▲  Kept these as you left them, but the starter changed them as well, so your build may need a change from the new version. Each git diff shows what the starter changed:
  │  .github/workflows/auto-labeler.yml -> .zerostarter/latest/.github/workflows/auto-labeler.yml
  │    git -C "<project>" diff <blob> <blob>
  │  .gitignore -> .zerostarter/latest/.gitignore
  │    git -C "<project>" diff <blob> <blob>
  │  .tests/git.ts -> .zerostarter/latest/.tests/git.ts
  │    git -C "<project>" diff <blob> <blob>
  │  api/hono/src/index.ts -> .zerostarter/latest/api/hono/src/index.ts
  │    git -C "<project>" diff <blob> <blob>
  │  packages/extra/new.ts -> .zerostarter/latest/packages/extra/new.ts
  │
  └  Synced to the latest ZeroStarter. Check it with: bun run --cwd "<project>" check-types
`)
  for (const path of [WORKFLOW, ".gitignore", ".tests/git.ts", INDEX]) {
    expect(readFileSync(join(project, `.zerostarter/latest/${path}`), "utf8")).toBe(
      readFileSync(join(starter, path), "utf8"),
    )
  }
  expect(git(project, "status", "--porcelain")).not.toContain(".zerostarter")
  for (const secret of secrets) expect(() => git(project, "cat-file", "-e", secret)).toThrow()

  const { dependencies } = JSON.parse(readFileSync(join(project, "api/hono/package.json"), "utf8"))
  expect(dependencies).toMatchObject({ "@packages/fresh": "workspace:*" })
  expect(readFileSync(join(project, "bun.lock"), "utf8")).toContain(
    '["@packages/fresh@workspace:packages/fresh"]',
  )

  expect(
    Object.keys(JSON.parse(readFileSync(join(project, "package.json"), "utf8")).scripts)[0],
  ).toBe("a-new-script")
  const checks = [
    ["bun", "fmt", "--check", "package.json", "api/hono/package.json"],
    ["bun", "run", "turbo", "run", "check-types"],
  ]
  for (const cmd of checks) {
    const run = Bun.spawnSync(cmd, { cwd: project })
    expect({ exitCode: run.exitCode, out: run.stdout.toString() }).toMatchObject({ exitCode: 0 })
  }
}, 300_000)
