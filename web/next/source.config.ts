import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins"
import { defineConfig } from "fumadocs-mdx/config"
import { guessEmbeddedLanguages } from "shiki/core"

// WHY: these GitHub theme colours, punctuation and keywords' red among them, read under 4.5:1 on Fumadocs' code block background, so each takes the nearest Primer shade that passes.
const colorReplacements: Record<string, Record<string, string>> = {
  dark: { "#6a737d": "#8b949e" },
  light: {
    "#22863a": "#116329",
    "#6a737d": "#57606a",
    "#d73a49": "#cf222e",
    "#e36209": "#953800",
  },
}

export default defineConfig({
  mdxOptions: {
    rehypeCodeOptions: {
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        // WHY: the markdown grammar leaves its fences' languages unloaded, so each sample asks Fumadocs to load the languages its nested fences name.
        {
          name: "embedded-langs",
          _fd_prepare: async (code, { lang }) => guessEmbeddedLanguages(code, lang),
        },
        // WHY: Highlights takes no colorReplacements option, so each token's theme colour is swapped where Fumadocs writes it.
        {
          name: "color-replacements",
          span(node) {
            if (typeof node.properties.style !== "string") return
            node.properties.style = node.properties.style.replace(
              /--shiki-(dark|light):(#[0-9a-f]{6})/g,
              (_match, theme: string, color: string) =>
                `--shiki-${theme}:${colorReplacements[theme]?.[color] ?? color}`,
            )
          },
        },
      ],
    },
  },
})
