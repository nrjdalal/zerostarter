import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import {
  findUsernameByEmail,
  getFullNameByUsername,
  processChangelog,
} from "../../../../packages/scripts/src/changelog-manager"

// The two GitHub REST reads go through a stubbed fetch, so each test sees the exact URL and headers sent and answers from a table of routes; the processChangelog tests run the whole script on a throwaway CHANGELOG.md in a throwaway git repository.

type Route = { body: unknown; status?: number }

const sent: { headers: Headers; url: string }[] = []
let inFlight = 0
let maxInFlight = 0
let fetchSpy: { mockRestore: () => void } | undefined

const stubFetch = (routes: Record<string, Route>) => {
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input)
    sent.push({ headers: new Headers(init?.headers), url })
    inFlight++
    maxInFlight = Math.max(maxInFlight, inFlight)
    await Bun.sleep(5)
    inFlight--
    const route = routes[url] ?? { body: { message: "Not Found" }, status: 404 }
    return Response.json(route.body, { status: route.status ?? 200 })
  }) as typeof fetch)
}

beforeEach(() => {
  sent.length = 0
  inFlight = 0
  maxInFlight = 0
})

afterEach(() => {
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

describe("the GitHub reads", () => {
  test("findUsernameByEmail asks for one commit by that author and returns its login", async () => {
    stubFetch({
      "https://api.github.com/repos/acme/widgets/commits?author=dev%40example.com&per_page=1": {
        body: [{ author: { login: "devperson" } }],
      },
    })
    expect(await findUsernameByEmail("t0ken", "dev@example.com", "acme", "widgets")).toBe(
      "devperson",
    )
    expect(sent).toHaveLength(1)
    const headers = sent[0].headers
    expect(headers.get("accept")).toBe("application/vnd.github+json")
    expect(headers.get("authorization")).toBe("Bearer t0ken")
    expect(headers.get("user-agent")).toBe("changelog-manager")
    expect(headers.get("x-github-api-version")).toBe("2022-11-28")
  })

  test("findUsernameByEmail returns null for a commit with no linked account, and on an error", async () => {
    stubFetch({
      "https://api.github.com/repos/acme/widgets/commits?author=down%40example.com&per_page=1": {
        body: {},
        status: 500,
      },
      "https://api.github.com/repos/acme/widgets/commits?author=ghost%40example.com&per_page=1": {
        body: [{ author: null }],
      },
    })
    expect(await findUsernameByEmail("t0ken", "ghost@example.com", "acme", "widgets")).toBeNull()
    expect(await findUsernameByEmail("t0ken", "down@example.com", "acme", "widgets")).toBeNull()
  })

  test("getFullNameByUsername returns the profile name, and null when the user is missing", async () => {
    stubFetch({
      "https://api.github.com/users/octo-cat": { body: { name: "Octo Cat", login: "octo-cat" } },
    })
    expect(await getFullNameByUsername("t0ken", "octo-cat")).toBe("Octo Cat")
    expect(await getFullNameByUsername("t0ken", "nobody")).toBeNull()
    expect(sent.map((request) => request.url)).toEqual([
      "https://api.github.com/users/octo-cat",
      "https://api.github.com/users/nobody",
    ])
  })
})

const commit = async (subject: string, body?: string): Promise<string> => {
  await Bun.$`git commit -q --allow-empty -m ${subject} ${body ? ["-m", body] : []}`
  return (await Bun.$`git rev-parse HEAD`.text()).trim()
}

const revert = (sha: string) => `This reverts commit ${sha}.`

const pull = (n: number) => `[#${n}](https://github.com/acme/widgets/pull/${n})`

describe("processChangelog", () => {
  const env = { repository: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN }
  const cwd = process.cwd()
  let dir = ""

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "changelog-manager-"))
    process.chdir(dir)
    await Bun.$`git init -q -b canary ${dir}`
    await Bun.$`git -C ${dir} config user.email probe@example.com`
    await Bun.$`git -C ${dir} config user.name probe`
    await commit("chore: scaffold")
    process.env.GITHUB_REPOSITORY = "acme/widgets"
    process.env.GITHUB_TOKEN = "t0ken"
  })

  afterEach(() => {
    process.chdir(cwd)
    rmSync(dir, { force: true, recursive: true })
    if (env.repository === undefined) delete process.env.GITHUB_REPOSITORY
    else process.env.GITHUB_REPOSITORY = env.repository
    if (env.token === undefined) delete process.env.GITHUB_TOKEN
    else process.env.GITHUB_TOKEN = env.token
  })

  test("rewrites the newest contributors section one request at a time and leaves older sections alone", async () => {
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/abc123...v0.2.0)",
      "",
      "### ❤️ Contributors",
      "",
      "- Dev Person <dev@example.com>",
      "- Octo Cat ([@octo](https://github.com/octo))",
      "- Bot Account <12345+botacct@users.noreply.github.com>",
      "- Plain Name <nobody@example.com>",
      "",
      "## v0.1.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/def456...v0.1.0)",
      "",
      "### ❤️ Contributors",
      "",
      "- Dev Person <dev@example.com>",
      "",
    ].join("\n")
    await Bun.write(join(dir, "CHANGELOG.md"), changelog)
    stubFetch({
      "https://api.github.com/repos/acme/widgets/commits?author=dev%40example.com&per_page=1": {
        body: [{ author: { login: "devperson" } }],
      },
      "https://api.github.com/repos/acme/widgets/commits?author=nobody%40example.com&per_page=1": {
        body: [],
      },
      "https://api.github.com/users/botacct": { body: { name: null } },
      "https://api.github.com/users/devperson": { body: { name: "Dev Person" } },
      "https://api.github.com/users/octo": { body: { name: "Octavia Cat" } },
    })

    await processChangelog()

    const lines = (await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")
    expect(lines[4]).toBe(
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
    )
    expect(lines.slice(8, 12)).toEqual([
      "- Dev Person @devperson",
      "- Octavia Cat @octo",
      "- Bot Account @botacct",
      "- Plain Name <nobody@example.com>",
    ])
    expect(lines[19]).toBe("- Dev Person <dev@example.com>")
    expect(sent).toHaveLength(5)
    expect(maxInFlight).toBe(1)
  })

  test("drops a change and its revert when both land in the newest section, and an empty heading with them", async () => {
    const feat = await commit("feat: add widget (#11)")
    await commit("fix: unrelated (#12)")
    await commit('Revert "feat: add widget (#11)" (#13)', revert(feat))
    delete process.env.GITHUB_TOKEN
    await Bun.write(
      join(dir, "CHANGELOG.md"),
      [
        "# Changelog",
        "",
        "## v0.2.0",
        "",
        "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
        "",
        "### 🚀 Enhancements",
        "",
        `- Add widget" (${pull(11)}, ${pull(13)})`,
        `- Add widget (${pull(11)})`,
        "",
        "### 🩹 Fixes",
        "",
        `- Unrelated (${pull(12)})`,
        "",
        "## v0.1.0",
        "",
      ].join("\n"),
    )

    await processChangelog()

    expect(await Bun.file(join(dir, "CHANGELOG.md")).text()).toBe(
      [
        "# Changelog",
        "",
        "## v0.2.0",
        "",
        "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
        "",
        "### 🩹 Fixes",
        "",
        `- Unrelated (${pull(12)})`,
        "",
        "## v0.1.0",
        "",
      ].join("\n"),
    )
  })

  test("keeps the revert of a change an earlier version shipped, and a change whose revert was reverted", async () => {
    const shipped = await commit("feat: old thing (#21)")
    const feat = await commit("feat: new thing (#31)")
    const undo = await commit('Revert "feat: new thing (#31)" (#32)', revert(feat))
    await commit('Revert "feat: old thing (#21)" (#22)', revert(shipped))
    await commit('Revert "Revert "feat: new thing (#31)" (#32)" (#33)', revert(undo))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- New thing"" (${pull(31)}, ${pull(32)}, ${pull(33)})`,
      `- Old thing" (${pull(21)}, ${pull(22)})`,
      `- New thing" (${pull(31)}, ${pull(32)})`,
      `- New thing (${pull(31)})`,
      "",
      "## v0.1.0",
      "",
      "### 🚀 Enhancements",
      "",
      `- Old thing (${pull(21)})`,
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(
      changelog.filter((line) => !line.includes("/pull/32)") && !line.includes("/pull/33)")),
    )
  })

  test("pairs a revert with no PR of its own, which renders with only the PR its quoted title names", async () => {
    const shipped = await commit("feat: old thing (#21)")
    const feat = await commit("feat: add widget (#11)")
    await commit('Revert "feat: add widget (#11)"', revert(feat))
    await commit('Revert "feat: old thing (#21)"', revert(shipped))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- Old thing" (${pull(21)})`,
      `- Add widget" (${pull(11)})`,
      `- Add widget (${pull(11)})`,
      "",
      "## v0.1.0",
      "",
      "### 🚀 Enhancements",
      "",
      `- Old thing (${pull(21)})`,
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(
      changelog.filter((line) => !line.includes("Add widget")),
    )
  })

  test("drops a breaking change and its revert from the breaking changes list too", async () => {
    const feat = await commit("feat!: drop widget v1 (#11)")
    await commit("fix: unrelated (#12)")
    await commit('Revert "feat!: drop widget v1 (#11)" (#13)', revert(feat))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- ⚠️  Drop widget v1 (${pull(11)})`,
      `- ⚠️  Drop widget v1 " (${pull(11)}, ${pull(13)})`,
      "",
      "### 🩹 Fixes",
      "",
      `- Unrelated (${pull(12)})`,
      "",
      "#### ⚠️ Breaking Changes",
      "",
      `- ⚠️  Drop widget v1 (${pull(11)})`,
      `- ⚠️  Drop widget v1 " (${pull(11)}, ${pull(13)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual([
      ...changelog.slice(0, 6),
      ...changelog.slice(11, 15),
      ...changelog.slice(20),
    ])
  })

  test("keeps a revert with no PR of its own of a breaking change an earlier version shipped, in both places", async () => {
    const shipped = await commit("feat!: drop widget v1 (#21)")
    await commit('Revert "feat!: drop widget v1 (#21)"', revert(shipped))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- ⚠️  Drop widget v1 " (${pull(21)})`,
      "",
      "#### ⚠️ Breaking Changes",
      "",
      `- ⚠️  Drop widget v1 " (${pull(21)})`,
      "",
      "## v0.1.0",
      "",
      "### 🚀 Enhancements",
      "",
      `- ⚠️  Drop widget v1 (${pull(21)})`,
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(changelog)
  })

  test("drops a change a revert-type commit reverts, since changelogen lists no revert type", async () => {
    const feat = await commit("feat(web): move the components (#26)")
    await commit("fix: unrelated (#12)")
    await commit("revert(web): move the components back (#26) (#35)", revert(feat))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- **web:** Move the components (${pull(26)})`,
      "",
      "### 🩹 Fixes",
      "",
      `- Unrelated (${pull(12)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual([
      ...changelog.slice(0, 6),
      ...changelog.slice(10),
    ])
  })

  test("keeps a squash whose body carries a revert line but whose subject is no revert, and its target", async () => {
    const old = await commit("feat: old (#40)")
    await commit("feat: redo old and add new (#41)", `* wip\n\n${revert(old)}`)
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- Old (${pull(40)})`,
      `- Redo old and add new (${pull(41)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(changelog)
  })

  test("pairs a revert-type commit with no sha by the PR numbers its subject names besides its own", async () => {
    await commit("feat(config): format with bun fmt (#15)")
    await commit("feat(auth): host-only auth (#17)")
    await commit("fix: unrelated (#12)")
    await commit("revert: format with oxfmt again (#15) (#16)")
    await commit("revert: back out #17 to re-merge it bundled (#18)")
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- **config:** Format with bun fmt (${pull(15)})`,
      `- **auth:** Host-only auth (${pull(17)})`,
      "",
      "### 🩹 Fixes",
      "",
      `- Unrelated (${pull(12)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual([
      ...changelog.slice(0, 6),
      ...changelog.slice(11),
    ])
  })

  test("keeps a change whose revert-type revert was itself reverted, though neither revert has a line", async () => {
    const feat = await commit("feat(web): add widget (#4)")
    const undo = await commit("revert(web): undo the widget (#4) (#5)", revert(feat))
    await commit('Revert "revert(web): undo the widget (#4) (#5)" (#6)', revert(undo))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- **web:** Add widget (${pull(4)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(changelog)
  })

  test("pairs a revert-type commit that lists each target by its short sha on a body line", async () => {
    const baseline = await commit("feat(web-start): baseline, an exact copy (#87)")
    const lint = await commit("chore(lint): skip the generated route tree (#94)")
    await commit("fix: unrelated (#12)")
    await commit(
      "revert(web-start): take the web/start commits out of canary (#104)",
      [
        "* revert(web-start): take the web/start commits out of canary",
        "",
        "This reverts, newest first:",
        "",
        `- ${lint.slice(0, 8)} skip the generated route tree (#94)`,
        `- ${baseline.slice(0, 8)} baseline, an exact copy (#87)`,
      ].join("\n"),
    )
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- **web-start:** Baseline, an exact copy (${pull(87)})`,
      "",
      "### 🩹 Fixes",
      "",
      `- Unrelated (${pull(12)})`,
      "",
      "### 🏡 Chore",
      "",
      `- **lint:** Skip the generated route tree (${pull(94)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual([
      ...changelog.slice(0, 6),
      ...changelog.slice(10, 14),
      ...changelog.slice(18),
    ])
  })

  test("pairs a revert-type commit by its subject's PR number only when it names exactly one besides its own", async () => {
    await commit("feat: new menu (#50)")
    await commit("feat: old menu redesign (#52)")
    await commit("revert: back out #52, the menu work moves to #50 (#53)")
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- New menu (${pull(50)})`,
      `- Old menu redesign (${pull(52)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(changelog)
  })

  test("pairs a revert-type commit by a short sha its body names after reverts", async () => {
    const feat = await commit("feat(web): migrate the data table (#80)")
    await commit("revert: back out the data table migration (#82)", `Reverts ${feat.slice(0, 8)}.`)
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- **web:** Migrate the data table (${pull(80)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual([
      ...changelog.slice(0, 6),
      ...changelog.slice(10),
    ])
  })

  test("drops both changes a listed revert reverts in one commit, and its own line", async () => {
    const a = await commit("feat: a (#60)")
    const b = await commit("feat: b (#61)")
    await commit('Revert "feat: a and b" (#62)', [revert(b), "", revert(a)].join("\n"))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- A (${pull(60)})`,
      `- B (${pull(61)})`,
      `- A and b " (${pull(62)})`,
      "",
      "### 🩹 Fixes",
      "",
      `- Unrelated (${pull(12)})`,
      "",
      "## v0.1.0",
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual([
      ...changelog.slice(0, 6),
      ...changelog.slice(12),
    ])
  })

  test("keeps a listed revert that undoes one change an earlier version shipped and one in the window, and drops the in-window one", async () => {
    const old = await commit("feat: old (#1)")
    const b = await commit("feat: b (#2)")
    await commit('Revert "feat: old" and "feat: b" (#4)', [revert(b), "", revert(old)].join("\n"))
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- B (${pull(2)})`,
      `- Old" and "feat: b" (${pull(4)})`,
      "",
      "## v0.1.0",
      "",
      "### 🚀 Enhancements",
      "",
      `- Old (${pull(1)})`,
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(
      changelog.filter((line) => !line.includes("/pull/2)")),
    )
  })

  test("drops a change and its squashed revert when the revert's body also reverts a commit that stayed on its branch", async () => {
    await commit("feat: c (#12)")
    const a = await commit("feat: a (#11)")
    await commit(
      'Revert "feat: a (#11)" (#13)',
      [revert(a), "", revert("0123456789abcdef0123456789abcdef01234567")].join("\n"),
    )
    delete process.env.GITHUB_TOKEN
    const changelog = [
      "# Changelog",
      "",
      "## v0.2.0",
      "",
      "[compare changes](https://github.com/acme/widgets/compare/v0.1.0...v0.2.0)",
      "",
      "### 🚀 Enhancements",
      "",
      `- C (${pull(12)})`,
      `- A (${pull(11)})`,
      `- A" (${pull(11)}, ${pull(13)})`,
      "",
    ]
    await Bun.write(join(dir, "CHANGELOG.md"), changelog.join("\n"))

    await processChangelog()

    expect((await Bun.file(join(dir, "CHANGELOG.md")).text()).split("\n")).toEqual(
      changelog.filter((line) => !line.includes("/pull/11)")),
    )
  })
})
