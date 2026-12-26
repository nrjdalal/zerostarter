import type { UserConfig } from "tsdown"
import { defineConfig } from "tsdown"

type BundleDeps = {
  neverBundle?: (string | RegExp)[]
  alwaysBundle?: (string | RegExp)[]
}

// Shared tsdown config for every built package: validates env in build:prepare via the caller's getSafeEnv when it passes one (passed in so this package stays env-agnostic, avoiding a tooling<->env cycle), emits dts, and minifies. A package with an env check passes its name, env and getSafeEnv; every caller adds only its entries, any bundle overrides, any step for after the build, and whether its files stay apart.
export const definePackageConfig = (options: {
  name?: string
  env?: Record<string, unknown>
  getSafeEnv?: (env: Record<string, unknown>, name?: string) => unknown
  define?: Record<string, string>
  deps?: BundleDeps
  // The entry list for a package that ships more than one, replacing rather than adding to the default, so a caller listing extras restates src/index.ts too.
  entry?: UserConfig["entry"]
  onDone?: () => Promise<void>
  // WHY: keeps each source file as a file of its own, since a page loads a file whole.
  unbundle?: boolean
}) => {
  const { name, env = {}, getSafeEnv, define, deps, entry, onDone, unbundle } = options

  return [
    defineConfig({
      ...(define ? { define } : {}),
      ...(deps ? { deps } : {}),
      entry: entry ?? ["src/index.ts"],
      hooks: {
        "build:done": onDone,
        "build:prepare": () => {
          getSafeEnv?.(env, name)
        },
      },
      minify: true,
      unbundle,
    }),
  ]
}
