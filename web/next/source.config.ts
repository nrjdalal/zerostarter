import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins"
import { defineConfig } from "fumadocs-mdx/config"
import { guessEmbeddedLanguages } from "shiki/core"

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
      ],
    },
  },
})
