import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins"
import { defineConfig } from "fumadocs-mdx/config"
import { guessEmbeddedLanguages } from "shiki/core"

export default defineConfig({
  mdxOptions: {
    // WHY: a build worker's first lines can pass Shiki's default 500 ms per-line limit, which leaves the rest of the line one light colour.
    rehypeCodeOptions: {
      tokenizeTimeLimit: 0,
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        // WHY: Shiki's markdown grammar leaves its fences' languages unloaded (embeddedLangsLazy), so each sample asks Fumadocs to load the languages its nested fences name.
        {
          name: "embedded-langs",
          _fd_prepare: async (code, { lang }) => guessEmbeddedLanguages(code, lang),
        },
      ],
    },
  },
})
