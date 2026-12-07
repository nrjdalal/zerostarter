import { expect, test } from "bun:test"
import { join } from "node:path"

const root = join(import.meta.dir, "..")

const lint = async (name: string, source: string) => {
  const file = join(root, `.generated/oxlintrc-${name}.ts`)
  await Bun.write(file, source)
  try {
    return Bun.spawnSync([join(root, "node_modules/.bin/oxlint"), file], { cwd: root }).exitCode
  } finally {
    await Bun.file(file).delete()
  }
}

test("object keys read id, the ids it points at, title, name, the rest A to Z, then timestamps", async () => {
  expect(await lint("title-first", `export const row = { title: "t", id: "1" }\n`)).toBe(1)
  expect(
    await lint(
      "grouped",
      `export const row = { id: "1", userId: "u", title: "t", name: "n", value: "v", createdAt: 0, updatedAt: 0 }\n`,
    ),
  ).toBe(0)
})
