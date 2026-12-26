import { readdirSync, readFileSync } from "node:fs"

import { join } from "pathe"

const ui = "src/components/ui/"

// WHY: every page loads the CSS of every part in components/ui, so a production build makes none for a part that no file in src or content imports. In dev each part keeps its CSS, so a new import shows its style at once.
const unusedUi = {
  Once(root, { result }) {
    const css = root.source?.input.file ?? ""
    if (process.env.NODE_ENV !== "production" || !css.endsWith("/src/app/globals.css")) return
    const web = join(css, "../../..")
    const files = ["content", "src"].flatMap((dir) =>
      readdirSync(join(web, dir), { recursive: true })
        .filter((file) => /\.(mdx?|tsx?)$/.test(file))
        .map((file) => join(dir, file)),
    )
    const unused = new Set(files.filter((file) => file.startsWith(ui)))
    const read = (file) => {
      // WHY: any quoted path that ends in a part's name counts, so import(), a re-export and a relative path do too
      const paths = /["'`][@.][\w@./-]*\/([\w-]+)["'`]/g
      for (const [, name] of readFileSync(join(web, file), "utf8").matchAll(paths))
        if (unused.delete(`${ui}${name}.tsx`)) read(`${ui}${name}.tsx`)
    }
    for (const file of files) if (!file.startsWith(ui)) read(file)
    for (const file of unused) root.append({ name: "source", params: `not "../../${file}"` })
    // WHY: Tailwind has the kept build cache watch src, but not content, so a part that a content page starts to use would stay without a style
    result.messages.push({ dir: join(web, "content"), glob: "**/*", type: "dir-dependency" })
  },
  postcssPlugin: "unused-ui",
}

const config = {
  plugins: [unusedUi, "@tailwindcss/postcss"],
}

export default config
