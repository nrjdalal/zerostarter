import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

const root = join(import.meta.dir, "../../../..")
const config = join(root, ".oxlintrc.jsonc")
const dir = mkdtempSync(join(tmpdir(), "oxlint-plugin-"))

afterAll(() => rmSync(dir, { force: true, recursive: true }))

const RULE = "local(export-at-declaration)"

const lint = async (source: string) => {
  const file = join(dir, `${crypto.randomUUID()}.tsx`)
  await Bun.write(file, source)
  const proc = Bun.spawnSync(
    [process.execPath, "x", "oxlint", "-c", config, "--format", "json", file],
    { cwd: root, stderr: "pipe", stdout: "pipe" },
  )
  const { diagnostics } = JSON.parse(proc.stdout.toString()) as {
    diagnostics: { code: string; message: string }[]
  }
  return diagnostics.filter(({ code }) => code === RULE).map(({ message }) => message)
}

describe("local/export-at-declaration", () => {
  test("refuses an export list of names the file declares", async () => {
    expect(
      await lint(
        "const Card = () => null\ntype CardProps = { id: string }\nexport { Card }\nexport type { CardProps }\n",
      ),
    ).toEqual([
      "Export Card where it is declared, not in an export list.",
      "Export CardProps where it is declared, not in an export list.",
    ])
  })

  test("takes an export at the declaration", async () => {
    expect(
      await lint("export const Card = () => null\nexport type CardProps = { id: string }\n"),
    ).toEqual([])
  })

  test("takes a re-export, which has no declaration to sit on", async () => {
    expect(
      await lint(
        'import { features } from "./features"\nexport { features }\nexport { DirectionProvider } from "@base-ui/react/direction-provider"\n',
      ),
    ).toEqual([])
  })
})

const ruleConfig = join(dir, "error-rules.json")

const lintRule = async (rule: string, source: string) => {
  await Bun.write(
    ruleConfig,
    JSON.stringify({
      jsPlugins: [join(root, "packages/scripts/src/oxlint-plugin.ts")],
      rules: { [`local/${rule}`]: "error" },
    }),
  )
  const file = join(dir, `${crypto.randomUUID()}.tsx`)
  await Bun.write(file, source)
  const proc = Bun.spawnSync(
    [process.execPath, "x", "oxlint", "-c", ruleConfig, "--format", "json", file],
    { cwd: root, stderr: "pipe", stdout: "pipe" },
  )
  const { diagnostics } = JSON.parse(proc.stdout.toString()) as {
    diagnostics: { code: string; message: string }[]
  }
  return diagnostics.filter(({ code }) => code === `local(${rule})`).map(({ message }) => message)
}

describe("local/no-error-toast", () => {
  test("refuses an error toast built by hand", async () => {
    expect(
      await lintRule("no-error-toast", 'toast.add({ title: "Nope", type: "error" })\n'),
    ).toEqual(["Show an error toast through toastError(error, fallback)."])
  })

  test("refuses an error type written as a template literal", async () => {
    expect(
      await lintRule("no-error-toast", "toast.add({ title: `Nope`, type: `error` })\n"),
    ).toEqual(["Show an error toast through toastError(error, fallback)."])
  })

  test("refuses a quoted key and a bracket call", async () => {
    expect(
      await lintRule(
        "no-error-toast",
        'toast["add"]({ title: "Nope", "type": "error" })\ntoast.add({ title: "Nope", "type": `error` })\n',
      ),
    ).toEqual([
      "Show an error toast through toastError(error, fallback).",
      "Show an error toast through toastError(error, fallback).",
    ])
  })

  test("takes a success toast and toastError", async () => {
    expect(
      await lintRule(
        "no-error-toast",
        'toast.add({ title: "Saved", type: "success" })\ntoastError(error, "Nope")\n',
      ),
    ).toEqual([])
  })
})

describe("local/no-error-copy", () => {
  test("refuses the failure line in a string and in JSX text", async () => {
    expect(
      await lintRule(
        "no-error-copy",
        'const a = "Something went wrong"\nconst b = <p>Something went wrong</p>\n',
      ),
    ).toEqual([
      "Show the failure line through ErrorState.",
      "Show the failure line through ErrorState.",
    ])
  })

  test("refuses the failure line in a template literal", async () => {
    expect(await lintRule("no-error-copy", "const a = `Something went wrong`\n")).toEqual([
      "Show the failure line through ErrorState.",
    ])
  })

  test("takes other copy", async () => {
    expect(await lintRule("no-error-copy", 'const a = "Request failed"\n')).toEqual([])
  })
})
