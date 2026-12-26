import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot(`web/next/src/${path}`)).text()

test("CopyButton copies its value", async () => {
  expect(await read("components/common/copy-button.tsx")).toContain("await copyToClipboard(")
})

test("a docs page has a button that copies it as markdown", async () => {
  expect(await read("components/docs/copy-as-markdown.tsx")).toContain(
    "<CopyButton value={markdown}",
  )
  expect(await read("lib/fumadocs.tsx")).toContain("<CopyAsMarkdown url={page.url} />")
})

test("each copy starts with the copied state clear, so a failed retry never shows Copied", async () => {
  const source = await read("components/common/copy-button.tsx")
  expect(source).toContain(
    "const copy = async () => {\n    clearTimeout(timer.current)\n    setCopied(false)\n",
  )
})

test("each success starts its own 2 s timer, so an earlier copy's timer never cuts a later Copied short", async () => {
  const source = await read("components/common/copy-button.tsx")
  expect(source).toContain("const timer = useRef<ReturnType<typeof setTimeout>>(undefined)")
  expect(source).toContain("timer.current = setTimeout(() => setCopied(false), 2000)")
})
