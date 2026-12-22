import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot(`web/next/src/${path}`)).text()

test("CopyButton copies through copyToClipboard and clears its copied state from the click, with no effect", async () => {
  const source = await read("components/common/copy-button.tsx")
  expect(source).toContain("export const CopyButton = ({")
  expect(source).toContain("value: string | (() => Promise<string>)")
  expect(source).toContain("copyToClipboard(")
  expect(source).toContain("setTimeout(() => setCopied(false), 2000)")
  expect(source).not.toContain("useEffect")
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

test("the code window and the docs page copy through CopyButton, with no copy state of their own", async () => {
  for (const path of [
    "components/marketing/code-window.tsx",
    "components/docs/copy-as-markdown.tsx",
  ]) {
    const source = await read(path)
    expect(source).toContain('from "@/components/common/copy-button"')
    expect(source).toContain("<CopyButton")
    expect(source).not.toContain("useState")
    expect(source).not.toContain("useEffect")
    expect(source).not.toContain("copyToClipboard")
  }
})
