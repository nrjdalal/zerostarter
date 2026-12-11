import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins"
import { defineConfig } from "fumadocs-mdx/config"
import { guessEmbeddedLanguages } from "shiki/core"

export default defineConfig({
  mdxOptions: {
    rehypeCodeOptions: {
      // WHY: these GitHub theme colours read under 4.5:1 on Fumadocs' code block background, so each takes the nearest Primer shade that passes.
      colorReplacements: {
        "github-dark": { "#6a737d": "#8b949e" },
        "github-light": {
          "#22863a": "#116329",
          "#6a737d": "#57606a",
          "#d73a49": "#cf222e",
          "#e36209": "#953800",
        },
      },
      // WHY: a build worker's first lines can pass Shiki's default 500 ms per-line limit, which leaves the rest of the line one light colour.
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
