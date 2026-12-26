import { describe, expect, test } from "bun:test"

import { basename, join } from "pathe"

import { root } from "../../../root"
import { tmpDir } from "../../../tmp"

const config = join(root, ".oxlintrc.jsonc")
const dir = tmpDir("oxlint-plugin")

const RULE = "local(export-at-declaration)"

const probes = {
  "at-declaration.tsx": "export const Card = () => null\nexport type CardProps = { id: string }\n",
  "list.tsx":
    "const Card = () => null\ntype CardProps = { id: string }\nexport { Card }\nexport type { CardProps }\n",
  "re-export.tsx":
    'import { features } from "./features"\nexport { features }\nexport { DirectionProvider } from "@base-ui/react/direction-provider"\n',
}

// WHY: starting the linter is what costs the time here, so one run reads every probe
const diagnostics = await (async () => {
  for (const [name, source] of Object.entries(probes)) await Bun.write(join(dir, name), source)
  const files = Object.keys(probes).map((name) => join(dir, name))
  const proc = Bun.spawnSync(
    [process.execPath, "x", "oxlint", "-c", config, "--format", "json", ...files],
    { cwd: root, stderr: "pipe", stdout: "pipe" },
  )
  return (
    JSON.parse(proc.stdout.toString()) as {
      diagnostics: { code: string; filename: string; message: string }[]
    }
  ).diagnostics
})()

const messages = (name: keyof typeof probes) =>
  diagnostics
    .filter(({ code, filename }) => code === RULE && basename(filename) === name)
    .map(({ message }) => message)

describe("local/export-at-declaration", () => {
  test("refuses an export list of names the file declares", () => {
    expect(messages("list.tsx")).toEqual([
      "Export Card where it is declared, not in an export list.",
      "Export CardProps where it is declared, not in an export list.",
    ])
  })

  test("takes an export at the declaration", () => {
    expect(messages("at-declaration.tsx")).toEqual([])
  })

  test("takes a re-export, which has no declaration to sit on", () => {
    expect(messages("re-export.tsx")).toEqual([])
  })
})
