import type { Config } from "svgo"

export const svgoConfig: Config = {
  plugins: [
    {
      name: "preset-default",
      params: { overrides: { cleanupIds: false } },
    },
  ],
}
