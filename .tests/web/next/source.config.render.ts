import { createRequire } from "node:module"

import { join } from "pathe"

import config from "../../../web/next/source.config"

const web = createRequire(join(import.meta.dir, "../../../web/next/package.json"))
const { rehypeCode } = await import(web.resolve("fumadocs-core/mdx-plugins"))

type Node = {
  children?: Node[]
  properties?: { className?: string[]; style?: string }
  tagName?: string
  type: string
  value?: string
}

const pre = (lang: string, value: string): Node => ({
  children: [
    {
      children: [{ type: "text", value }],
      properties: { className: [`language-${lang}`] },
      tagName: "code",
      type: "element",
    },
  ],
  properties: {},
  tagName: "pre",
  type: "element",
})

const spans = (node: Node): string[] =>
  node.tagName === "span" && node.properties?.style
    ? [`${node.properties.style} ${node.children?.map((child) => child.value ?? "").join("")}`]
    : (node.children ?? []).flatMap(spans)

const { mdxOptions } = config
const preset = typeof mdxOptions === "function" ? await mdxOptions() : mdxOptions
const options = preset && "rehypeCodeOptions" in preset ? preset.rehypeCodeOptions : undefined

const render = async (lang: string, value: string) => {
  const tree: Node = { children: [pre(lang, value)], type: "root" }
  await rehypeCode(options)(tree)
  return spans(tree)
}

const ts =
  'const session = await auth.api.getSession({ disableCookieCache: true })\nif (!session?.user) redirect("/")'
const fast = await render("ts", ts)
const now = Date.now
let tick = 0
// WHY: each clock read a second after the last stands in for a cold build worker under load, where one line takes longer than Shiki's time limit.
Date.now = () => now() + (tick += 1000)
const slow = await render("ts", ts)
Date.now = now
const nested = await render(
  "markdown",
  '```bash\nbun run build\n```\n\n```json\n{ "name": "web" }\n```',
)

const tokens = await render(
  "tsx",
  '// a comment\nexport const Card = ({ title }: { title: string }) => <div className="card">{title}</div>',
)

console.log(JSON.stringify({ fast, nested, slow, tokens }))
