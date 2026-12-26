import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"

import { basename, join, normalize } from "pathe"

const tailwind = "@tailwindcss/postcss"
const ui = "src/components/ui/"
const nameOf = (path) => basename(path).replace(/\.[cm]?[jt]sx?$/, "")

// WHY: every page loads the CSS of every part in components/ui, so a production build makes none for a part that no file in src or content imports. In dev each part keeps its CSS, so a new import shows its style at once.
const unusedUi = {
  Once(root, { result }) {
    const css = normalize(root.source?.input.file ?? "")
    if (process.env.NODE_ENV !== "production" || !css.endsWith("/src/app/globals.css")) return
    const web = join(css, "../../..")
    const files = ["content", "src"].flatMap((dir) =>
      (existsSync(join(web, dir)) ? readdirSync(join(web, dir), { recursive: true }) : [])
        .filter((file) => /\.(mdx?|[cm]?[jt]sx?)$/.test(file))
        .map((file) => join(dir, file))
        .filter((file) => existsSync(join(web, file)) && statSync(join(web, file)).isFile()),
    )
    const unused = new Set(files.filter((file) => file.startsWith(ui) && nameOf(file) !== "index"))
    const read = (file) => {
      // WHY: any quoted path that ends in a part's name counts, so import(), a re-export and a relative path do too, and a path with a variable after @/, ./ or ui/, import.meta.glob and require.context count for every part
      const text = readFileSync(join(web, file), "utf8")
      const paths = text.matchAll(/["'`](?=([^"'`\s]*\/[^"'`\s]*)["'`])/g)
      const names = new Set([...paths].map(([, path]) => nameOf(path)))
      const any = /(\bui|[@.])\/[\w./-]*(\$\{|["'`]\s*\+)|import\.meta\.glob|require\.context/.test(
        text,
      )
      for (const part of unused)
        if (any || names.has(nameOf(part))) {
          unused.delete(part)
          read(part)
        }
    }
    for (const file of files) if (!unused.has(file)) read(file)
    for (const file of unused) root.append({ name: "source", params: `not "../../${file}"` })
    // WHY: Tailwind has the kept build cache watch src, but not content, so a part that a content page starts to use would stay without a style
    result.messages.push({ dir: join(web, "content"), glob: "**/*", type: "dir-dependency" })
  },
  postcssPlugin: "unused-ui",
}

// WHY: Webpack stops on a plugin that is an object, and Vite on a name in a list, so only a Turbopack build has the step
const config = {
  plugins: process.env.TURBOPACK ? [unusedUi, tailwind] : { [tailwind]: {} },
}

export default config
