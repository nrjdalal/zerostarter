import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins"
import { defineConfig } from "fumadocs-mdx/config"
import { guessEmbeddedLanguages } from "shiki/core"

// WHY: Highlights colours punctuation, like keywords, in GitHub light's keyword red, which reads under 4.5:1 on Fumadocs' code block background, so it takes the nearest Primer shade that passes.
const colorReplacements: Record<string, Record<string, string>> = {
  light: { "#d73a49": "#cf222e" },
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
